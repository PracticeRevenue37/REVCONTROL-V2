-- APPLIED (journal 206). Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 205 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798115492601 THEN RAISE EXCEPTION 'STOP: apply 0204 first (205 journal rows)'; END IF;
END $journal$;

-- 0205: Stripe billing (test mode first). Admin-editable plan catalogue, one subscription row per practice,
-- idempotent webhook event log, distinct-claim usage per billing period, and the RPCs the app calls.
-- Paid plans map to organizations.plan (default 'complete'); no engine is gated by plan here. Limits are warnings only.
-- Existing plan_settings, plan_features, the seat trigger and every existing function stay unchanged.
DO $preflight$ BEGIN
  IF to_regclass('public.organizations') IS NULL OR to_regclass('public.profiles') IS NULL OR to_regclass('public.audit_runs') IS NULL
     OR to_regclass('public.claims') IS NULL OR to_regclass('public.engine_settings') IS NULL OR to_regclass('public.audit_log') IS NULL THEN RAISE EXCEPTION 'STOP: base tables missing'; END IF;
  IF to_regprocedure('public.is_admin()') IS NULL OR to_regprocedure('public.require_admin()') IS NULL
     OR to_regprocedure('public.security_require_step_up()') IS NULL OR to_regprocedure('public.security_session_valid()') IS NULL THEN RAISE EXCEPTION 'STOP: security helpers missing'; END IF;
  IF to_regprocedure('public.org_active_seats(uuid,uuid)') IS NULL OR to_regprocedure('public.guard_org_plan()') IS NULL THEN RAISE EXCEPTION 'STOP: plan or seat helpers missing'; END IF;
  IF (SELECT prosrc FROM pg_proc WHERE oid = 'public.guard_org_plan()'::regprocedure) NOT LIKE '%app.allow_plan%' THEN RAISE EXCEPTION 'STOP: guard_org_plan no longer uses app.allow_plan'; END IF;
  IF pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conrelid = 'public.organizations'::regclass AND conname = 'organizations_plan_check')) NOT LIKE '%''complete''%' THEN RAISE EXCEPTION 'STOP: organizations plan check changed'; END IF;
  IF to_regclass('public.billing_plans') IS NOT NULL OR to_regclass('public.org_subscriptions') IS NOT NULL OR to_regclass('public.billing_events') IS NOT NULL
     OR to_regclass('public.billing_customers') IS NOT NULL OR to_regclass('public.billing_claim_usage') IS NOT NULL THEN RAISE EXCEPTION 'STOP: billing tables already exist'; END IF;
END $preflight$;

-- Helpers ---------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.billing_features_valid(f jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT f IS NOT NULL AND jsonb_typeof(f) = 'array' AND jsonb_array_length(f) <= 12
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(f) AS t(value) WHERE jsonb_typeof(t.value) <> 'string' OR length(btrim(t.value #>> '{}')) NOT BETWEEN 1 AND 120)
$$;

-- Plan catalogue (admin-editable) ----------------------------------------------------------------------------------
CREATE TABLE public.billing_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 300),
  price_cents integer CHECK (price_cents IS NULL OR price_cents BETWEEN 0 AND 10000000),
  currency text NOT NULL DEFAULT 'usd' CHECK (currency = 'usd'),
  "interval" text NOT NULL DEFAULT 'month' CHECK ("interval" = 'month'),
  claim_limit integer CHECK (claim_limit IS NULL OR claim_limit > 0),
  user_limit integer CHECK (user_limit IS NULL OR user_limit > 0),
  features jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (public.billing_features_valid(features)),
  stripe_price_id text CHECK (stripe_price_id IS NULL OR stripe_price_id ~ '^price_[A-Za-z0-9]{1,100}$'),
  stripe_lookup_key text CHECK (stripe_lookup_key IS NULL OR stripe_lookup_key ~ '^[a-z0-9_.-]{1,64}$'),
  checkout_enabled boolean NOT NULL DEFAULT false,
  contact_sales boolean NOT NULL DEFAULT false,
  org_plan text NOT NULL DEFAULT 'complete' CHECK (org_plan IN ('free','essentials','complete')),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 100,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT billing_plans_checkout_ready CHECK (NOT checkout_enabled OR (NOT contact_sales AND price_cents IS NOT NULL AND (stripe_price_id IS NOT NULL OR stripe_lookup_key IS NOT NULL)))
);
CREATE UNIQUE INDEX billing_plans_price_id_key ON public.billing_plans (stripe_price_id) WHERE stripe_price_id IS NOT NULL;
CREATE UNIQUE INDEX billing_plans_lookup_key_key ON public.billing_plans (stripe_lookup_key) WHERE stripe_lookup_key IS NOT NULL;

-- Stripe customer link and billing email (one row per practice) -----------------------------------------------------
CREATE TABLE public.billing_customers (
  org_id uuid PRIMARY KEY REFERENCES public.organizations(id),
  billing_email text CHECK (billing_email IS NULL OR length(billing_email) BETWEEN 3 AND 254),
  stripe_customer_id text UNIQUE CHECK (stripe_customer_id IS NULL OR stripe_customer_id ~ '^cus_[A-Za-z0-9]{1,100}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Current subscription state (one row per practice; written only by the webhook function) ---------------------------
CREATE TABLE public.org_subscriptions (
  org_id uuid PRIMARY KEY REFERENCES public.organizations(id),
  plan_code text NOT NULL REFERENCES public.billing_plans(code),
  status text NOT NULL CHECK (status IN ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused')),
  stripe_subscription_id text UNIQUE CHECK (stripe_subscription_id IS NULL OR stripe_subscription_id ~ '^sub_[A-Za-z0-9]{1,100}$'),
  stripe_price_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  past_due_since timestamptz,
  access_ended_at timestamptz,
  last_event_created timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Webhook event log: the primary key is the idempotency guard. No payloads, no card data. ---------------------------
CREATE TABLE public.billing_events (
  stripe_event_id text PRIMARY KEY CHECK (stripe_event_id ~ '^evt_[A-Za-z0-9_]{1,100}$'),
  type text NOT NULL,
  org_id uuid REFERENCES public.organizations(id),
  from_plan text,
  to_plan text,
  status text,
  amount_cents integer,
  outcome text NOT NULL DEFAULT 'received' CHECK (outcome IN ('received','applied','stale','unknown_price','no_org','ignored')),
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX billing_events_org_idx ON public.billing_events (org_id, received_at DESC);

-- Distinct audited claims per practice per billing period. claim_key is a one-way hash; staff and owners read counts only.
CREATE TABLE public.billing_claim_usage (
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  period_start date NOT NULL,
  claim_key text NOT NULL,
  first_run_id uuid,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, period_start, claim_key)
);

-- Grants and row level security -----------------------------------------------------------------------------------
REVOKE ALL ON TABLE public.billing_plans, public.billing_customers, public.org_subscriptions, public.billing_events, public.billing_claim_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.billing_plans, public.billing_customers, public.org_subscriptions, public.billing_events TO authenticated;
GRANT ALL ON public.billing_plans, public.billing_customers, public.org_subscriptions, public.billing_events, public.billing_claim_usage TO service_role;
ALTER TABLE public.billing_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_claim_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY billing_plans_admin_read ON public.billing_plans FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY billing_customers_admin_read ON public.billing_customers FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY org_subscriptions_admin_read ON public.org_subscriptions FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY billing_events_admin_read ON public.billing_events FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY security_session_max ON public.billing_plans AS RESTRICTIVE FOR ALL TO authenticated USING ((select public.security_session_valid())) WITH CHECK ((select public.security_session_valid()));
CREATE POLICY security_session_max ON public.billing_customers AS RESTRICTIVE FOR ALL TO authenticated USING ((select public.security_session_valid())) WITH CHECK ((select public.security_session_valid()));
CREATE POLICY security_session_max ON public.org_subscriptions AS RESTRICTIVE FOR ALL TO authenticated USING ((select public.security_session_valid())) WITH CHECK ((select public.security_session_valid()));
CREATE POLICY security_session_max ON public.billing_events AS RESTRICTIVE FOR ALL TO authenticated USING ((select public.security_session_valid())) WITH CHECK ((select public.security_session_valid()));
-- billing_claim_usage has RLS on and no policy for authenticated: only the service role and SECURITY DEFINER functions touch it.

-- Settings (read-only for the app; changed only by a reviewed run file) ---------------------------------------------
INSERT INTO public.engine_settings (key, value, description) VALUES
  ('billing.limit_mode', '"warn"'::jsonb, 'Plan limits: warn only (80% and 100%). No blocking in phase 1.'),
  ('billing.allow_live_keys', 'false'::jsonb, 'When false the server refuses Stripe live keys (sk_live_/rk_live_).'),
  ('billing.past_due_grace_days', '7'::jsonb, 'Days a past_due subscription keeps access before the practice moves to the free plan.')
ON CONFLICT (key) DO NOTHING;

-- Seed plans (dummy prices; staff edit them in the admin screen). Stripe price ids are added by staff after creating test prices.
INSERT INTO public.billing_plans (code, name, description, price_cents, claim_limit, user_limit, features, checkout_enabled, contact_sales, org_plan, sort_order) VALUES
  ('starter', 'Starter', 'For small practices getting started.', 9900, 500, 3, '["Up to 500 audited claims per month","3 users"]'::jsonb, false, false, 'complete', 10),
  ('professional', 'Professional', 'For growing practices.', 29900, 2500, 10, '["Up to 2,500 audited claims per month","10 users"]'::jsonb, false, false, 'complete', 20),
  ('business', 'Business', 'For multi-provider practices.', 69900, 10000, 25, '["Up to 10,000 audited claims per month","25 users"]'::jsonb, false, false, 'complete', 30),
  ('enterprise', 'Enterprise', 'Custom volume, users and terms.', NULL, NULL, NULL, '["Custom claim volume","Custom users","Contact sales"]'::jsonb, false, true, 'complete', 40)
ON CONFLICT (code) DO NOTHING;

-- Internal helpers -------------------------------------------------------------------------------------------------
CREATE FUNCTION public.billing_is_owner(p_org uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND org_id = p_org AND role = 'practice_owner' AND deactivated_at IS NULL)
$$;
REVOKE ALL ON FUNCTION public.billing_is_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.billing_is_owner(uuid) TO authenticated, service_role;

-- Billing period start: the Stripe period containing p_at for a subscriber, otherwise the UTC calendar month.
CREATE FUNCTION public.billing_period_start(p_org uuid, p_at timestamptz) RETURNS date LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(
    (SELECT (s.current_period_start AT TIME ZONE 'UTC')::date FROM public.org_subscriptions s
      WHERE s.org_id = p_org AND s.status IN ('active','trialing','past_due') AND s.current_period_start IS NOT NULL
        AND s.current_period_end IS NOT NULL AND p_at >= s.current_period_start AND p_at < s.current_period_end),
    date_trunc('month', p_at AT TIME ZONE 'UTC')::date)
$$;
REVOKE ALL ON FUNCTION public.billing_period_start(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_period_start(uuid, timestamptz) TO service_role;

-- Sets organizations.plan from the subscription row (paid access -> the plan's org_plan, ended -> free). Internal.
CREATE FUNCTION public.billing_sync_org_plan(p_org uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_target text;
BEGIN
  SELECT CASE WHEN s.status IN ('active','trialing','past_due') AND s.access_ended_at IS NULL THEN p.org_plan
              WHEN s.status IN ('canceled','unpaid','incomplete_expired') OR s.access_ended_at IS NOT NULL THEN 'free' END
    INTO v_target
    FROM public.org_subscriptions s JOIN public.billing_plans p ON p.code = s.plan_code WHERE s.org_id = p_org;
  IF NOT FOUND OR v_target IS NULL THEN RETURN; END IF;
  PERFORM set_config('app.allow_plan', 'on', true);
  UPDATE public.organizations SET plan = v_target WHERE id = p_org AND plan IS DISTINCT FROM v_target;
  PERFORM set_config('app.allow_plan', '', true);
END $$;
REVOKE ALL ON FUNCTION public.billing_sync_org_plan(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_sync_org_plan(uuid) TO service_role;

-- Public pricing: active plans only, no Stripe ids ------------------------------------------------------------------
CREATE FUNCTION public.billing_plans_public() RETURNS TABLE (code text, name text, description text, price_cents integer, currency text, "interval" text,
  claim_limit integer, user_limit integer, features jsonb, checkout_enabled boolean, contact_sales boolean, sort_order integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.code, p.name, p.description, p.price_cents, p.currency, p."interval", p.claim_limit, p.user_limit, p.features, p.checkout_enabled, p.contact_sales, p.sort_order
  FROM public.billing_plans p WHERE p.active ORDER BY p.sort_order, p.code
$$;
REVOKE ALL ON FUNCTION public.billing_plans_public() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.billing_plans_public() TO anon, authenticated, service_role;

-- Staff: save the catalogue. Fresh step-up, admin role, reason, audit row. Plans are never deleted, only set inactive. ---
CREATE FUNCTION public.admin_save_billing_plans(p_plans jsonb, p_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e jsonb; v_reason text := btrim(coalesce(p_reason, ''));
BEGIN
  PERFORM public.security_require_step_up();
  PERFORM public.require_admin();
  IF length(v_reason) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'REASON_REQUIRED' USING errcode = '22023'; END IF;
  IF jsonb_typeof(p_plans) IS DISTINCT FROM 'array' OR jsonb_array_length(p_plans) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'INVALID_PLANS' USING errcode = '22023'; END IF;
  FOR e IN SELECT value FROM jsonb_array_elements(p_plans) LOOP
    IF jsonb_typeof(e) <> 'object' OR EXISTS (SELECT 1 FROM jsonb_object_keys(e) k WHERE k NOT IN
       ('code','name','description','price_cents','claim_limit','user_limit','features','stripe_price_id','stripe_lookup_key','checkout_enabled','contact_sales','org_plan','active','sort_order'))
    THEN RAISE EXCEPTION 'INVALID_PLANS' USING errcode = '22023'; END IF;
    INSERT INTO public.billing_plans AS b (code, name, description, price_cents, claim_limit, user_limit, features, stripe_price_id, stripe_lookup_key,
        checkout_enabled, contact_sales, org_plan, active, sort_order, updated_by)
    VALUES (e ->> 'code', btrim(e ->> 'name'), coalesce(e ->> 'description', ''), (e ->> 'price_cents')::integer, (e ->> 'claim_limit')::integer, (e ->> 'user_limit')::integer,
        coalesce(e -> 'features', '[]'::jsonb), nullif(btrim(e ->> 'stripe_price_id'), ''), nullif(btrim(e ->> 'stripe_lookup_key'), ''),
        coalesce((e ->> 'checkout_enabled')::boolean, false), coalesce((e ->> 'contact_sales')::boolean, false), coalesce(e ->> 'org_plan', 'complete'),
        coalesce((e ->> 'active')::boolean, true), coalesce((e ->> 'sort_order')::integer, 100), auth.uid())
    ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, price_cents = EXCLUDED.price_cents, claim_limit = EXCLUDED.claim_limit,
        user_limit = EXCLUDED.user_limit, features = EXCLUDED.features, stripe_price_id = EXCLUDED.stripe_price_id, stripe_lookup_key = EXCLUDED.stripe_lookup_key,
        checkout_enabled = EXCLUDED.checkout_enabled, contact_sales = EXCLUDED.contact_sales, org_plan = EXCLUDED.org_plan, active = EXCLUDED.active,
        sort_order = EXCLUDED.sort_order, updated_by = EXCLUDED.updated_by, updated_at = now()
      WHERE b.code = EXCLUDED.code;
  END LOOP;
  INSERT INTO public.audit_log (actor_id, action, entity) VALUES (auth.uid(), 'billing_plan_saved', 'billing_plans');
END $$;
REVOKE ALL ON FUNCTION public.admin_save_billing_plans(jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_billing_plans(jsonb, text) TO authenticated, service_role;

-- Owner or staff: billing screen data (plan, status, period, usage against limits, warnings) ------------------------
CREATE FUNCTION public.billing_status(p_org uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.org_subscriptions%ROWTYPE; p public.billing_plans%ROWTYPE; v_has_sub boolean; v_start date; v_claims integer; v_users integer;
  v_cl integer; v_ul integer; v_grace integer; v_email text; v_is_test boolean; v_org_plan text;
BEGIN
  IF NOT (public.is_admin() OR public.billing_is_owner(p_org)) OR NOT public.security_session_valid() THEN RAISE EXCEPTION 'Not allowed' USING errcode = '42501'; END IF;
  SELECT coalesce(o.is_test, false), o.plan INTO v_is_test, v_org_plan FROM public.organizations o WHERE o.id = p_org;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown organization' USING errcode = '22023'; END IF;
  SELECT * INTO s FROM public.org_subscriptions WHERE org_id = p_org;
  v_has_sub := FOUND;
  IF v_has_sub THEN SELECT * INTO p FROM public.billing_plans WHERE code = s.plan_code; END IF;
  v_start := public.billing_period_start(p_org, now());
  SELECT count(*)::integer INTO v_claims FROM public.billing_claim_usage WHERE org_id = p_org AND period_start = v_start;
  v_users := public.org_active_seats(p_org);
  v_cl := CASE WHEN v_has_sub AND s.status IN ('active','trialing','past_due') THEN p.claim_limit END;
  v_ul := CASE WHEN v_has_sub AND s.status IN ('active','trialing','past_due') THEN p.user_limit END;
  v_grace := coalesce((SELECT (value #>> '{}')::integer FROM public.engine_settings WHERE key = 'billing.past_due_grace_days'), 7);
  SELECT billing_email INTO v_email FROM public.billing_customers WHERE org_id = p_org;
  RETURN jsonb_build_object(
    'plan_code', CASE WHEN v_has_sub THEN s.plan_code END, 'plan_name', CASE WHEN v_has_sub THEN p.name END,
    'status', CASE WHEN v_has_sub THEN s.status ELSE 'none' END,
    'period_start', v_start, 'period_end', CASE WHEN v_has_sub THEN s.current_period_end END,
    'cancel_at_period_end', v_has_sub AND s.cancel_at_period_end,
    'past_due_since', CASE WHEN v_has_sub THEN s.past_due_since END,
    'grace_ends_at', CASE WHEN v_has_sub AND s.past_due_since IS NOT NULL THEN s.past_due_since + make_interval(days => v_grace) END,
    'claims_used', v_claims, 'claim_limit', v_cl, 'users_active', v_users, 'user_limit', v_ul,
    'claims_level', CASE WHEN v_cl IS NULL THEN 'none' WHEN v_claims >= v_cl THEN 'limit' WHEN v_claims * 100 >= v_cl * 80 THEN 'warn80' ELSE 'ok' END,
    'users_level', CASE WHEN v_ul IS NULL THEN 'none' WHEN v_users >= v_ul THEN 'limit' WHEN v_users * 100 >= v_ul * 80 THEN 'warn80' ELSE 'ok' END,
    'limit_mode', coalesce((SELECT value #>> '{}' FROM public.engine_settings WHERE key = 'billing.limit_mode'), 'warn'),
    'usage_counted', NOT v_is_test, 'org_plan', v_org_plan, 'billing_email', v_email,
    'has_customer', EXISTS (SELECT 1 FROM public.billing_customers WHERE org_id = p_org AND stripe_customer_id IS NOT NULL));
END $$;
REVOKE ALL ON FUNCTION public.billing_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.billing_status(uuid) TO authenticated, service_role;

-- Owner or staff: set the billing email (the app defaults it to the owner's login email). The address is never logged. ---
CREATE FUNCTION public.billing_set_email(p_org uuid, p_email text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v text := lower(btrim(coalesce(p_email, '')));
BEGIN
  IF NOT (public.is_admin() OR public.billing_is_owner(p_org)) OR NOT public.security_session_valid() THEN RAISE EXCEPTION 'Not allowed' USING errcode = '42501'; END IF;
  IF length(v) NOT BETWEEN 3 AND 254 OR v !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN RAISE EXCEPTION 'INVALID_EMAIL' USING errcode = '22023'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org) THEN RAISE EXCEPTION 'Unknown organization' USING errcode = '22023'; END IF;
  INSERT INTO public.billing_customers AS c (org_id, billing_email) VALUES (p_org, v)
    ON CONFLICT (org_id) DO UPDATE SET billing_email = EXCLUDED.billing_email, updated_at = now() WHERE c.org_id = EXCLUDED.org_id;
  INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id) VALUES (auth.uid(), p_org, 'billing_email_changed', 'billing_customers', p_org);
END $$;
REVOKE ALL ON FUNCTION public.billing_set_email(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.billing_set_email(uuid, text) TO authenticated, service_role;

-- Service role only (server code) ----------------------------------------------------------------------------------
CREATE FUNCTION public.billing_link_customer(p_org uuid, p_customer text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_existing text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed' USING errcode = '42501'; END IF;
  IF p_customer IS NULL OR p_customer !~ '^cus_[A-Za-z0-9]{1,100}$' THEN RAISE EXCEPTION 'INVALID_CUSTOMER' USING errcode = '22023'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org) THEN RAISE EXCEPTION 'Unknown organization' USING errcode = '22023'; END IF;
  SELECT stripe_customer_id INTO v_existing FROM public.billing_customers WHERE org_id = p_org;
  IF v_existing IS NOT NULL AND v_existing <> p_customer THEN RAISE EXCEPTION 'BILLING_CUSTOMER_EXISTS' USING errcode = '22023'; END IF;
  INSERT INTO public.billing_customers AS c (org_id, stripe_customer_id) VALUES (p_org, p_customer)
    ON CONFLICT (org_id) DO UPDATE SET stripe_customer_id = EXCLUDED.stripe_customer_id, updated_at = now() WHERE c.org_id = EXCLUDED.org_id AND c.stripe_customer_id IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.billing_link_customer(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_link_customer(uuid, text) TO service_role;

-- Records the distinct claims of a completed Tier 1 run (dates of service inside the run period, the predicate the engines use).
-- Test organizations are excluded. Re-auditing a claim in the same billing period adds nothing. Returns newly counted claims.
CREATE FUNCTION public.billing_record_run_usage(p_run uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.audit_runs%ROWTYPE; v_test boolean; v_start date; v_n integer;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed' USING errcode = '42501'; END IF;
  SELECT * INTO r FROM public.audit_runs WHERE id = p_run;
  IF NOT FOUND OR r.tier IS DISTINCT FROM 1 OR r.status IS DISTINCT FROM 'complete' THEN RETURN 0; END IF;
  SELECT coalesce(is_test, false) INTO v_test FROM public.organizations WHERE id = r.org_id;
  IF NOT FOUND OR v_test THEN RETURN 0; END IF;
  v_start := public.billing_period_start(r.org_id, coalesce(r.finished_at, now()));
  INSERT INTO public.billing_claim_usage (org_id, period_start, claim_key, first_run_id)
  SELECT DISTINCT r.org_id, v_start, encode(sha256(convert_to(c.org_id::text || '|' || coalesce(nullif(btrim(c.claim_number), ''), c.id::text), 'UTF8')), 'hex'), p_run
    FROM public.claims c
   WHERE c.org_id = r.org_id AND (r.period_start IS NULL OR c.dos >= r.period_start) AND (r.period_end IS NULL OR c.dos <= r.period_end)
  ON CONFLICT (org_id, period_start, claim_key) DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END $$;
REVOKE ALL ON FUNCTION public.billing_record_run_usage(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_record_run_usage(uuid) TO service_role;

-- Applies one verified Stripe event. The event id is the idempotency key; older subscription snapshots are ignored.
-- Input keys only: event_id, type, created, org_id, customer_id, subscription_id, price_id, lookup_key, status, period_start,
-- period_end, cancel_at_period_end, amount_cents. Returns {"outcome": ...}.
CREATE FUNCTION public.billing_apply_event(p_event jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e jsonb := p_event; v_id text; v_type text; v_created timestamptz; v_org uuid; v_ins integer; v_status text; v_plan public.billing_plans%ROWTYPE; v_plan_found boolean;
  v_sub public.org_subscriptions%ROWTYPE; v_has_sub boolean; v_old_code text; v_new_code text; v_amount integer;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed' USING errcode = '42501'; END IF;
  IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR EXISTS (SELECT 1 FROM jsonb_object_keys(e) k WHERE k NOT IN
     ('event_id','type','created','org_id','customer_id','subscription_id','price_id','lookup_key','status','period_start','period_end','cancel_at_period_end','amount_cents'))
  THEN RAISE EXCEPTION 'INVALID_EVENT' USING errcode = '22023'; END IF;
  v_id := e ->> 'event_id'; v_type := e ->> 'type'; v_created := (e ->> 'created')::timestamptz; v_amount := (e ->> 'amount_cents')::integer;
  IF v_id IS NULL OR v_id !~ '^evt_[A-Za-z0-9_]{1,100}$' OR v_created IS NULL OR v_type NOT IN
     ('checkout.session.completed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','invoice.paid','invoice.payment_failed')
  THEN RAISE EXCEPTION 'INVALID_EVENT' USING errcode = '22023'; END IF;
  v_org := nullif(e ->> 'org_id', '')::uuid;
  IF v_org IS NULL OR NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = v_org) THEN
    INSERT INTO public.billing_events (stripe_event_id, type, amount_cents, outcome) VALUES (v_id, v_type, v_amount, 'no_org') ON CONFLICT (stripe_event_id) DO NOTHING;
    GET DIAGNOSTICS v_ins = ROW_COUNT;
    RETURN jsonb_build_object('outcome', CASE WHEN v_ins = 0 THEN 'duplicate' ELSE 'no_org' END);
  END IF;
  INSERT INTO public.billing_events (stripe_event_id, type, org_id, amount_cents) VALUES (v_id, v_type, v_org, v_amount) ON CONFLICT (stripe_event_id) DO NOTHING;
  GET DIAGNOSTICS v_ins = ROW_COUNT;
  IF v_ins = 0 THEN RETURN jsonb_build_object('outcome', 'duplicate'); END IF;
  PERFORM 1 FROM public.organizations WHERE id = v_org FOR UPDATE;
  SELECT * INTO v_sub FROM public.org_subscriptions WHERE org_id = v_org;
  v_has_sub := FOUND;
  v_old_code := CASE WHEN v_has_sub THEN v_sub.plan_code END;

  IF v_type = 'checkout.session.completed' THEN
    IF nullif(e ->> 'customer_id', '') IS NOT NULL THEN PERFORM public.billing_link_customer(v_org, e ->> 'customer_id'); END IF;
    UPDATE public.billing_events SET outcome = 'applied' WHERE stripe_event_id = v_id;
    INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id) VALUES (NULL, v_org, 'billing_checkout_completed', 'org_subscriptions', v_org);
    RETURN jsonb_build_object('outcome', 'applied');
  END IF;

  IF v_type IN ('customer.subscription.created','customer.subscription.updated','customer.subscription.deleted') THEN
    v_status := CASE WHEN v_type = 'customer.subscription.deleted' THEN 'canceled' ELSE e ->> 'status' END;
    IF v_status IS NULL OR v_status NOT IN ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused') THEN RAISE EXCEPTION 'INVALID_EVENT' USING errcode = '22023'; END IF;
    SELECT * INTO v_plan FROM public.billing_plans
     WHERE (nullif(e ->> 'price_id', '') IS NOT NULL AND stripe_price_id = e ->> 'price_id') OR (nullif(e ->> 'lookup_key', '') IS NOT NULL AND stripe_lookup_key = e ->> 'lookup_key') LIMIT 1;
    v_plan_found := FOUND;
    IF NOT v_plan_found AND (NOT v_has_sub OR v_type <> 'customer.subscription.deleted') THEN
      UPDATE public.billing_events SET outcome = CASE WHEN v_type = 'customer.subscription.deleted' THEN 'ignored' ELSE 'unknown_price' END, status = v_status WHERE stripe_event_id = v_id;
      RETURN jsonb_build_object('outcome', CASE WHEN v_type = 'customer.subscription.deleted' THEN 'ignored' ELSE 'unknown_price' END);
    END IF;
    IF v_has_sub AND v_sub.last_event_created IS NOT NULL AND v_created < v_sub.last_event_created THEN
      UPDATE public.billing_events SET outcome = 'stale', status = v_status WHERE stripe_event_id = v_id;
      RETURN jsonb_build_object('outcome', 'stale');
    END IF;
    v_new_code := CASE WHEN v_plan_found THEN v_plan.code ELSE v_old_code END;
    INSERT INTO public.org_subscriptions AS s (org_id, plan_code, status, stripe_subscription_id, stripe_price_id, current_period_start, current_period_end,
        cancel_at_period_end, past_due_since, access_ended_at, last_event_created)
    VALUES (v_org, v_new_code, v_status, nullif(e ->> 'subscription_id', ''), nullif(e ->> 'price_id', ''), (e ->> 'period_start')::timestamptz, (e ->> 'period_end')::timestamptz,
        coalesce((e ->> 'cancel_at_period_end')::boolean, false),
        CASE WHEN v_status = 'past_due' THEN v_created END,
        CASE WHEN v_status IN ('canceled','unpaid','incomplete_expired') THEN v_created END, v_created)
    ON CONFLICT (org_id) DO UPDATE SET plan_code = EXCLUDED.plan_code, status = EXCLUDED.status,
        stripe_subscription_id = coalesce(EXCLUDED.stripe_subscription_id, s.stripe_subscription_id), stripe_price_id = coalesce(EXCLUDED.stripe_price_id, s.stripe_price_id),
        current_period_start = coalesce(EXCLUDED.current_period_start, s.current_period_start), current_period_end = coalesce(EXCLUDED.current_period_end, s.current_period_end),
        cancel_at_period_end = EXCLUDED.cancel_at_period_end,
        past_due_since = CASE WHEN EXCLUDED.status = 'past_due' THEN coalesce(s.past_due_since, EXCLUDED.past_due_since) END,
        access_ended_at = CASE WHEN EXCLUDED.status IN ('canceled','unpaid','incomplete_expired') THEN coalesce(s.access_ended_at, EXCLUDED.access_ended_at) ELSE NULL END,
        last_event_created = EXCLUDED.last_event_created, updated_at = now()
      WHERE s.org_id = EXCLUDED.org_id;
    PERFORM public.billing_sync_org_plan(v_org);
    UPDATE public.billing_events SET outcome = 'applied', from_plan = v_old_code, to_plan = v_new_code, status = v_status WHERE stripe_event_id = v_id;
    IF v_old_code IS DISTINCT FROM v_new_code THEN
      INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id) VALUES (NULL, v_org, 'billing_plan_changed', 'org_subscriptions', v_org);
    END IF;
    IF v_status = 'canceled' THEN
      INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id) VALUES (NULL, v_org, 'billing_subscription_canceled', 'org_subscriptions', v_org);
    ELSIF coalesce((e ->> 'cancel_at_period_end')::boolean, false) AND NOT (v_has_sub AND v_sub.cancel_at_period_end) THEN
      INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id) VALUES (NULL, v_org, 'billing_cancel_scheduled', 'org_subscriptions', v_org);
    END IF;
    RETURN jsonb_build_object('outcome', 'applied');
  END IF;

  IF v_type = 'invoice.paid' THEN
    UPDATE public.org_subscriptions SET status = CASE WHEN status = 'past_due' THEN 'active' ELSE status END, past_due_since = NULL,
        access_ended_at = CASE WHEN status = 'past_due' THEN NULL ELSE access_ended_at END, updated_at = now()
     WHERE org_id = v_org;
    PERFORM public.billing_sync_org_plan(v_org);
    UPDATE public.billing_events SET outcome = 'applied', to_plan = v_old_code WHERE stripe_event_id = v_id;
    INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id) VALUES (NULL, v_org, 'billing_payment_succeeded', 'org_subscriptions', v_org);
    RETURN jsonb_build_object('outcome', 'applied');
  END IF;

  -- invoice.payment_failed
  UPDATE public.org_subscriptions SET status = 'past_due', past_due_since = coalesce(past_due_since, v_created), updated_at = now()
   WHERE org_id = v_org AND status IN ('active','trialing','past_due');
  UPDATE public.billing_events SET outcome = 'applied', to_plan = v_old_code, status = 'past_due' WHERE stripe_event_id = v_id;
  INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id) VALUES (NULL, v_org, 'billing_payment_failed', 'org_subscriptions', v_org);
  RETURN jsonb_build_object('outcome', 'applied');
END $$;
REVOKE ALL ON FUNCTION public.billing_apply_event(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_apply_event(jsonb) TO service_role;

-- Daily: past_due subscriptions older than the grace period lose paid access (organization moves to free). Returns the count.
CREATE FUNCTION public.billing_enforce_grace() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_days integer; v_n integer := 0;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed' USING errcode = '42501'; END IF;
  v_days := coalesce((SELECT (value #>> '{}')::integer FROM public.engine_settings WHERE key = 'billing.past_due_grace_days'), 7);
  FOR r IN SELECT org_id FROM public.org_subscriptions
            WHERE status = 'past_due' AND access_ended_at IS NULL AND past_due_since IS NOT NULL AND past_due_since < now() - make_interval(days => v_days) LOOP
    UPDATE public.org_subscriptions SET access_ended_at = now(), updated_at = now() WHERE org_id = r.org_id AND status = 'past_due' AND access_ended_at IS NULL;
    PERFORM public.billing_sync_org_plan(r.org_id);
    INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id) VALUES (NULL, r.org_id, 'billing_access_ended', 'org_subscriptions', r.org_id);
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END $$;
REVOKE ALL ON FUNCTION public.billing_enforce_grace() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_enforce_grace() TO service_role;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('ca4f84590b19e97495c9ca975b291111a9ccb13c811a31508c4532ea86fcd15b', 1798201892601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM 'ca4f84590b19e97495c9ca975b291111a9ccb13c811a31508c4532ea86fcd15b' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 206 THEN RAISE EXCEPTION 'STOP: 0205 must be the latest migration'; END IF;
  IF EXISTS (SELECT 1 FROM public.org_subscriptions) OR EXISTS (SELECT 1 FROM public.billing_events) OR EXISTS (SELECT 1 FROM public.billing_claim_usage) OR EXISTS (SELECT 1 FROM public.billing_customers) THEN RAISE EXCEPTION 'STOP: billing data exists; export it before undo'; END IF;
END $undo_guard$;
DROP FUNCTION public.billing_enforce_grace();
DROP FUNCTION public.billing_apply_event(jsonb);
DROP FUNCTION public.billing_record_run_usage(uuid);
DROP FUNCTION public.billing_link_customer(uuid, text);
DROP FUNCTION public.billing_set_email(uuid, text);
DROP FUNCTION public.billing_status(uuid);
DROP FUNCTION public.admin_save_billing_plans(jsonb, text);
DROP FUNCTION public.billing_plans_public();
DROP FUNCTION public.billing_sync_org_plan(uuid);
DROP FUNCTION public.billing_period_start(uuid, timestamptz);
DROP FUNCTION public.billing_is_owner(uuid);
DROP TABLE public.billing_claim_usage;
DROP TABLE public.billing_events;
DROP TABLE public.org_subscriptions;
DROP TABLE public.billing_customers;
DROP TABLE public.billing_plans;
DROP FUNCTION public.billing_features_valid(jsonb);
DELETE FROM public.engine_settings WHERE key IN ('billing.limit_mode','billing.allow_live_keys','billing.past_due_grace_days');
DELETE FROM drizzle.__drizzle_migrations WHERE hash='ca4f84590b19e97495c9ca975b291111a9ccb13c811a31508c4532ea86fcd15b' AND created_at=1798201892601;
COMMIT;
*/

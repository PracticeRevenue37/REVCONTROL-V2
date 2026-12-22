-- APPLIED (journal 207). Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 206 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798201892601 THEN RAISE EXCEPTION 'STOP: apply 0205 first (206 journal rows)'; END IF;
END $journal$;

-- 0206: billing past_due fix. While a subscription stays past_due, billing_apply_event keeps access_ended_at
-- (set by billing_enforce_grace after the grace period), so a later subscription.updated cannot restore a paid
-- plan without payment. access_ended_at clears only on active/trialing or invoice.paid. Only the access_ended_at
-- expression changes; the function is replaced in full with the same signature, so grants stay.

DO $preflight$ BEGIN
  IF to_regprocedure('public.billing_apply_event(jsonb)') IS NULL THEN RAISE EXCEPTION 'STOP: billing_apply_event(jsonb) missing'; END IF;
  IF to_regprocedure('public.billing_sync_org_plan(uuid)') IS NULL OR to_regprocedure('public.billing_enforce_grace()') IS NULL THEN RAISE EXCEPTION 'STOP: billing helpers missing'; END IF;
  IF strpos(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.billing_apply_event(jsonb)'::regprocedure), E'\r', ''), $old$access_ended_at = CASE WHEN EXCLUDED.status IN ('canceled','unpaid','incomplete_expired') THEN coalesce(s.access_ended_at, EXCLUDED.access_ended_at) ELSE NULL END$old$) = 0 THEN RAISE EXCEPTION 'STOP: billing_apply_event body changed since 0205'; END IF;
  IF strpos(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.billing_apply_event(jsonb)'::regprocedure), E'\r', ''), $new$access_ended_at = CASE WHEN EXCLUDED.status IN ('canceled','unpaid','incomplete_expired') THEN coalesce(s.access_ended_at, EXCLUDED.access_ended_at) WHEN EXCLUDED.status = 'past_due' THEN s.access_ended_at WHEN EXCLUDED.status IN ('active','trialing') THEN NULL ELSE s.access_ended_at END$new$) > 0 THEN RAISE EXCEPTION 'STOP: 0206 already applied'; END IF;
  IF has_function_privilege('anon', 'public.billing_apply_event(jsonb)', 'EXECUTE') OR has_function_privilege('authenticated', 'public.billing_apply_event(jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.billing_apply_event(jsonb)', 'EXECUTE') THEN RAISE EXCEPTION 'STOP: billing_apply_event grants changed'; END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION public.billing_apply_event(p_event jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
        access_ended_at = CASE WHEN EXCLUDED.status IN ('canceled','unpaid','incomplete_expired') THEN coalesce(s.access_ended_at, EXCLUDED.access_ended_at) WHEN EXCLUDED.status = 'past_due' THEN s.access_ended_at WHEN EXCLUDED.status IN ('active','trialing') THEN NULL ELSE s.access_ended_at END,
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

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('d1ca6f3d1345085316686a274df1fb567ae919e3aa5918513e7991d41f324121', 1798288292601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM 'd1ca6f3d1345085316686a274df1fb567ae919e3aa5918513e7991d41f324121' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 207 THEN RAISE EXCEPTION 'STOP: 0206 must be the latest migration'; END IF;
  IF strpos(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.billing_apply_event(jsonb)'::regprocedure), E'\r', ''), $new$access_ended_at = CASE WHEN EXCLUDED.status IN ('canceled','unpaid','incomplete_expired') THEN coalesce(s.access_ended_at, EXCLUDED.access_ended_at) WHEN EXCLUDED.status = 'past_due' THEN s.access_ended_at WHEN EXCLUDED.status IN ('active','trialing') THEN NULL ELSE s.access_ended_at END$new$) = 0 THEN RAISE EXCEPTION 'STOP: billing_apply_event is not the 0206 body'; END IF;
END $undo_guard$;
CREATE OR REPLACE FUNCTION public.billing_apply_event(p_event jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
DELETE FROM drizzle.__drizzle_migrations WHERE hash='d1ca6f3d1345085316686a274df1fb567ae919e3aa5918513e7991d41f324121' AND created_at=1798288292601;
COMMIT;
*/

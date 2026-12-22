-- Disposable database only, after 0206 is applied there. Everything is rolled back; all rows are synthetic.
-- Scenario: past_due -> grace ended -> still past_due after a newer subscription.updated -> org stays free -> invoice.paid -> org complete.
-- On 0205 (before 0206) step 4 fails with STEP4_ACCESS_RESET: that is the bug this migration fixes.
BEGIN;
DO $$ BEGIN
 IF current_setting('revlens.disposable',true) IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'DISPOSABLE_TARGET_REQUIRED'; END IF;
END $$;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
DO $$
DECLARE v_org uuid := gen_random_uuid(); v_out jsonb; v_plan text; v_ended_before timestamptz; v_ended timestamptz; v_status text;
BEGIN
 INSERT INTO organizations(id,name,plan,is_test) VALUES (v_org,'Synthetic Past Due Practice (TEST)','free',true);
 UPDATE billing_plans SET stripe_price_id = 'price_synstarter' WHERE code = 'starter';

 -- 1. Subscription created, active: the org moves to the paid plan.
 v_out := billing_apply_event(jsonb_build_object('event_id','evt_synsub1','type','customer.subscription.created','created','2026-12-01T10:00:00Z',
   'org_id',v_org,'customer_id','cus_synone','subscription_id','sub_synone','price_id','price_synstarter','status','active',
   'period_start','2026-12-01T00:00:00Z','period_end','2027-01-01T00:00:00Z','cancel_at_period_end',false));
 IF v_out->>'outcome' <> 'applied' THEN RAISE EXCEPTION 'STEP1_OUTCOME %', v_out; END IF;
 SELECT plan INTO v_plan FROM organizations WHERE id = v_org;
 IF v_plan <> 'complete' THEN RAISE EXCEPTION 'STEP1_PLAN %', v_plan; END IF;

 -- 2. Payment fails: past_due, access still on.
 v_out := billing_apply_event(jsonb_build_object('event_id','evt_synfail1','type','invoice.payment_failed','created','2026-12-02T10:00:00Z','org_id',v_org));
 IF v_out->>'outcome' <> 'applied' THEN RAISE EXCEPTION 'STEP2_OUTCOME %', v_out; END IF;
 SELECT status INTO v_status FROM org_subscriptions WHERE org_id = v_org;
 IF v_status <> 'past_due' THEN RAISE EXCEPTION 'STEP2_STATUS %', v_status; END IF;
 SELECT plan INTO v_plan FROM organizations WHERE id = v_org;
 IF v_plan <> 'complete' THEN RAISE EXCEPTION 'STEP2_PLAN_EARLY %', v_plan; END IF;

 -- 3. Grace period ends (backdated past the setting): access ended, org moves to free.
 UPDATE org_subscriptions SET past_due_since = now() - interval '8 days' WHERE org_id = v_org AND status = 'past_due';
 PERFORM billing_enforce_grace();
 SELECT access_ended_at INTO v_ended FROM org_subscriptions WHERE org_id = v_org;
 IF v_ended IS NULL THEN RAISE EXCEPTION 'STEP3_NOT_ENDED'; END IF;
 SELECT plan INTO v_plan FROM organizations WHERE id = v_org;
 IF v_plan <> 'free' THEN RAISE EXCEPTION 'STEP3_PLAN %', v_plan; END IF;
 v_ended_before := v_ended;

 -- 4. A newer subscription.updated that is still past_due must not restore access.
 v_out := billing_apply_event(jsonb_build_object('event_id','evt_synsub2','type','customer.subscription.updated','created','2026-12-03T10:00:00Z',
   'org_id',v_org,'customer_id','cus_synone','subscription_id','sub_synone','price_id','price_synstarter','status','past_due',
   'period_start','2026-12-01T00:00:00Z','period_end','2027-01-01T00:00:00Z','cancel_at_period_end',false));
 IF v_out->>'outcome' <> 'applied' THEN RAISE EXCEPTION 'STEP4_OUTCOME %', v_out; END IF;
 SELECT access_ended_at, status INTO v_ended, v_status FROM org_subscriptions WHERE org_id = v_org;
 IF v_ended IS NULL THEN RAISE EXCEPTION 'STEP4_ACCESS_RESET'; END IF;
 IF v_ended IS DISTINCT FROM v_ended_before THEN RAISE EXCEPTION 'STEP4_ACCESS_CHANGED % -> %', v_ended_before, v_ended; END IF;
 IF v_status <> 'past_due' THEN RAISE EXCEPTION 'STEP4_STATUS %', v_status; END IF;
 SELECT plan INTO v_plan FROM organizations WHERE id = v_org;
 IF v_plan <> 'free' THEN RAISE EXCEPTION 'STEP4_PLAN_RESTORED %', v_plan; END IF;

 -- 5. Replaying the failed-invoice event is a duplicate and changes nothing.
 v_out := billing_apply_event(jsonb_build_object('event_id','evt_synfail1','type','invoice.payment_failed','created','2026-12-02T10:00:00Z','org_id',v_org));
 IF v_out->>'outcome' <> 'duplicate' THEN RAISE EXCEPTION 'STEP5_DUPLICATE %', v_out; END IF;

 -- 6. Payment succeeds: access restored, org back on the paid plan.
 v_out := billing_apply_event(jsonb_build_object('event_id','evt_synpaid1','type','invoice.paid','created','2026-12-04T10:00:00Z','org_id',v_org));
 IF v_out->>'outcome' <> 'applied' THEN RAISE EXCEPTION 'STEP6_OUTCOME %', v_out; END IF;
 SELECT access_ended_at, status INTO v_ended, v_status FROM org_subscriptions WHERE org_id = v_org;
 IF v_ended IS NOT NULL THEN RAISE EXCEPTION 'STEP6_NOT_CLEARED'; END IF;
 IF v_status <> 'active' THEN RAISE EXCEPTION 'STEP6_STATUS %', v_status; END IF;
 SELECT plan INTO v_plan FROM organizations WHERE id = v_org;
 IF v_plan <> 'complete' THEN RAISE EXCEPTION 'STEP6_PLAN %', v_plan; END IF;

 RAISE NOTICE 'billing_past_due_grace: all steps passed (rolled back)';
END $$;
ROLLBACK;

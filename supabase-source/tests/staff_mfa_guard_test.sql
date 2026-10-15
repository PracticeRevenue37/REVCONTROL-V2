-- Run ONLY against the TEST project, inside a transaction (rolled back).
-- Expects synthetic users: :staff (coder with verified factor), :practice (owner), :admin.
begin;
select public.check_staff_mfa_removals();                       -- records staff baseline
-- 1. staff deletes own verified factor directly -> flagged, signed out, alert
delete from auth.mfa_factors where user_id = :'staff' and status = 'verified';
select public.check_staff_mfa_removals() = 1 as staff_removal_detected;
select exists(select 1 from security_events where kind='staff_mfa_removal_blocked' and user_id=:'staff') as event_logged;
select exists(select 1 from jsonb_array_elements(public.admin_alerts_for_job()) a where a->>'kind'='staff_mfa_removal_blocked') as alert_shown;
-- 2. unverified setup cleanup never flags
delete from auth.mfa_factors where user_id = :'staff' and status = 'unverified';
select public.check_staff_mfa_removals() = 0 as unverified_cleanup_ok;
-- 3. practice user removal never flags
delete from auth.mfa_factors where user_id = :'practice';
select public.check_staff_mfa_removals() = 0 as practice_turn_off_ok;
rollback;

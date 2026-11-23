-- PROPOSED ONLY — DO NOT APPLY WITHOUT FIZA'S EXPLICIT "GO" AND CONFIRMED BACKUP.
-- Purpose: Fire runs_email_sample when a Tier 2 audit_runs row is INSERTed as awaiting_notes
-- OR UPDATEd into status = 'awaiting_notes' (from a different status).
-- Idempotency is doubly protected by OLD.status IS DISTINCT FROM NEW.status and
-- queue_email's dedupe key ('sample:' || new.id).

DO $$
DECLARE
  v_fn_md5 text;
  v_trig_md5 text;
BEGIN
  SELECT md5(pg_get_functiondef('public.email_on_sample()'::regprocedure)) INTO v_fn_md5;
  IF v_fn_md5 IS DISTINCT FROM 'ed498b60b1ad8073a5d06caadb307810' THEN
    RAISE EXCEPTION 'BASELINE_MISMATCH: email_on_sample md5=%', v_fn_md5;
  END IF;

  SELECT md5(pg_get_triggerdef(t.oid)) INTO v_trig_md5
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'audit_runs' AND t.tgname = 'runs_email_sample' AND NOT t.tgisinternal;
  IF v_trig_md5 IS DISTINCT FROM '6fc9b41f714ee76876df8bf8d75b1e2b' THEN
    RAISE EXCEPTION 'BASELINE_MISMATCH: runs_email_sample md5=%', v_trig_md5;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.email_on_sample()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
  if new.tier = 2
     and new.status = 'awaiting_notes'
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.queue_email(
      new.org_id,
      'sample_ready',
      jsonb_build_object('path', '/app/audits/' || new.id || '/sample'),
      'sample:' || new.id
    );
  end if;
  return new;
end $function$;

DROP TRIGGER runs_email_sample ON public.audit_runs;
CREATE TRIGGER runs_email_sample
  AFTER INSERT OR UPDATE OF status ON public.audit_runs
  FOR EACH ROW EXECUTE FUNCTION public.email_on_sample();
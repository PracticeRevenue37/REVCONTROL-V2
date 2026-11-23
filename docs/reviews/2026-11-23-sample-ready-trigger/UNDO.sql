-- Exact rollback to baseline (fn_md5 ed498b60b1ad8073a5d06caadb307810, trig_md5 6fc9b41f714ee76876df8bf8d75b1e2b)
CREATE OR REPLACE FUNCTION public.email_on_sample()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
  if new.tier = 2 and new.status = 'awaiting_notes' then
    perform public.queue_email(new.org_id, 'sample_ready', jsonb_build_object('path', '/app/audits/' || new.id || '/sample'),
                               'sample:' || new.id);
  end if;
  return new;
end $function$;

DROP TRIGGER IF EXISTS runs_email_sample ON public.audit_runs;
CREATE TRIGGER runs_email_sample
  AFTER INSERT ON public.audit_runs
  FOR EACH ROW EXECUTE FUNCTION public.email_on_sample();
-- Compatible worker rollback first; never relabel partial runs complete.
DROP TRIGGER IF EXISTS audit_run_partial_guard ON public.audit_runs;
CREATE OR REPLACE FUNCTION public.run_hold_reason(p_run uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_excl text; v_mon text;
begin
  select case when exists (select 1 from exclusion_checks where run_id = p_run and result in ('possible_match','confirmed_match')
                           and review_decision is null)
              then 'Exclusion list match waiting for admin review' end into v_excl;
  if exists (select 1 from audit_runs where id = p_run and monitoring_month is not null) then
    v_mon := public.monitoring_review_reason(p_run);
  end if;
  return nullif(concat_ws('; ', v_excl, v_mon), '');
end $function$;

-- Retain enum label/helpers/data and append-only audit events.

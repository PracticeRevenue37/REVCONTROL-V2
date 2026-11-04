CREATE TABLE public.tier2_cancel_reasons (
  run_id uuid PRIMARY KEY REFERENCES public.audit_runs(id) ON DELETE CASCADE,
  org_id uuid NOT NULL,
  reason text NOT NULL,
  cancelled_by uuid,
  cancelled_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.tier2_cancel_reasons TO authenticated;
GRANT ALL ON public.tier2_cancel_reasons TO service_role;
ALTER TABLE public.tier2_cancel_reasons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read cancel reasons" ON public.tier2_cancel_reasons FOR SELECT TO authenticated USING (public.is_admin());

INSERT INTO public.tier2_cancel_reasons (run_id, org_id, reason, cancelled_by, cancelled_at)
  SELECT id, org_id, cancel_reason, cancelled_by, coalesce(cancelled_at, now()) FROM public.audit_runs WHERE cancel_reason IS NOT NULL;
UPDATE public.audit_runs SET cancel_reason = NULL WHERE cancel_reason IS NOT NULL;
COMMENT ON COLUMN public.audit_runs.cancel_reason IS 'DEPRECATED: practice-readable; replaced by admin-only tier2_cancel_reasons';

CREATE OR REPLACE FUNCTION public.admin_cancel_tier2_request(p_run uuid, p_reason text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r record;
begin
  perform public.security_require_step_up();
  perform public.require_admin();
  if coalesce(trim(p_reason), '') = '' then raise exception 'Please give a reason for cancelling'; end if;
  select id, org_id, tier, status::text as status into r from audit_runs where id = p_run for update;
  if r is null then raise exception 'Audit not found'; end if;
  if r.tier <> 2 or r.status <> 'awaiting_notes' then raise exception 'Only a chart-review request waiting for notes can be cancelled'; end if;
  update audit_runs set status = 'cancelled'::run_status, cancelled_at = now(), cancelled_by = auth.uid() where id = p_run;
  insert into tier2_cancel_reasons (run_id, org_id, reason, cancelled_by) values (p_run, r.org_id, trim(p_reason), auth.uid());
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), r.org_id, 'tier2_request_cancelled', 'audit_runs', p_run);
end $function$;
REVOKE ALL ON FUNCTION public.admin_cancel_tier2_request(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_cancel_tier2_request(uuid, text) TO authenticated;
-- REVIEW ONLY / NOT APPLIED. DDL only; no schedules or credentials altered.
-- A single successful transaction per UTC dispatch month, previous-month data.
CREATE TABLE public.monitoring_dispatch_months (
 dispatch_month date PRIMARY KEY,
 completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 runs_enqueued integer NOT NULL CHECK (runs_enqueued>=0)
);
GRANT ALL ON public.monitoring_dispatch_months TO service_role;
REVOKE ALL ON public.monitoring_dispatch_months FROM PUBLIC,anon,authenticated;
ALTER TABLE public.monitoring_dispatch_months ENABLE ROW LEVEL SECURITY;
-- No browser policies; worker-only history. Extend role_isolation_matrix before applying.
CREATE FUNCTION public.monitoring_dispatch_due() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE t timestamp:=statement_timestamp() AT TIME ZONE 'UTC'; m date;
 outcomes jsonb; item jsonb; n integer:=0;
BEGIN
 m:=date_trunc('month',t)::date;
 IF t<m::timestamp+interval '2 days 6 hours' THEN
  RETURN jsonb_build_object('status','not_due');
 END IF;
 IF NOT pg_try_advisory_xact_lock(731204,1) THEN
  RETURN jsonb_build_object('status','busy');
 END IF;
 IF EXISTS(SELECT 1 FROM public.monitoring_dispatch_months WHERE dispatch_month=m) THEN
  RETURN jsonb_build_object('status','already_completed');
 END IF;
 outcomes:=public.monitoring_monthly_tick(t::date,NULL::uuid);
 FOR item IN SELECT value FROM jsonb_array_elements(outcomes) LOOP
  IF item->>'run_id' IS NOT NULL AND NOT coalesce((item->>'no_data')::boolean,false) THEN
   PERFORM public.enqueue_audit_run((item->>'run_id')::uuid);
   n:=n+1;
  END IF;
 END LOOP;
 INSERT INTO public.monitoring_dispatch_months(dispatch_month,runs_enqueued) VALUES(m,n);
 RETURN jsonb_build_object('status','completed','runs',n);
END $$;
REVOKE ALL ON FUNCTION public.monitoring_dispatch_due() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.monitoring_dispatch_due() TO service_role;
-- No exception handler: a failure rolls back tick, enqueues and completion together.
-- Existing minute worker drains committed queue; no nested HTTP and no new schedule.

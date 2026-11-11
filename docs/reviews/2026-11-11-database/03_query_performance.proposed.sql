-- PROPOSED ONLY; do not apply before synthetic equivalence/performance checks and SQL go.
-- One migration transaction. Existing authorization, estimates and audit engines unchanged.
CREATE OR REPLACE FUNCTION public.appeal_workbench(p_org uuid)
 RETURNS TABLE(denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[], category text, amount numeric, expected numeric, estimate numeric, rate numeric, rate_basis integer, appeal_deadline date, days_left integer, claim_ref text, cpt text, has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date, recovered_amount numeric, attachments jsonb, updated_at timestamp with time zone, standard_estimate numeric, default_rate numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$;

CREATE OR REPLACE FUNCTION public.data_quality_issues(p_org uuid)
 RETURNS TABLE(line_id uuid, issue text, claim_ref text, dos date, code text, detail text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$;

CREATE OR REPLACE FUNCTION public.data_quality_report(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$;

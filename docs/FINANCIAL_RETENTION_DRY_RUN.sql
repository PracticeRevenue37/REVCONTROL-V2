-- SELECT ONLY. Fixed review clock. No files, rows or objects are removed.
WITH due AS (
 SELECT o.id FROM public.organizations o WHERE NOT coalesce(o.is_internal,false)
 AND NOT coalesce(o.is_client,false) AND o.phi_purged_at IS NULL
 AND EXISTS(SELECT 1 FROM public.files f WHERE f.org_id=o.id)
 AND (SELECT max(r.published_at) FROM public.reports r WHERE r.org_id=o.id AND r.unpublished_at IS NULL)
 <timestamptz '2026-11-09 16:10:00+00'-interval '90 days'
), counts AS (
 SELECT 'practices_due' item,count(*) n FROM due
 UNION ALL SELECT 'files',count(*) FROM public.files WHERE org_id IN(SELECT id FROM due)
 UNION ALL SELECT 'chart_notes',count(*) FROM public.chart_notes WHERE org_id IN(SELECT id FROM due)
 UNION ALL SELECT 'denials_preserved',count(*) FROM public.denials WHERE org_id IN(SELECT id FROM due)
 UNION ALL SELECT 'remits_preserved',count(*) FROM public.remits WHERE org_id IN(SELECT id FROM due)
 UNION ALL SELECT 'appeals_preserved',count(*) FROM public.appeals WHERE org_id IN(SELECT id FROM due)
 UNION ALL SELECT 'recovery_preserved',count(*) FROM public.recovery_ledger WHERE org_id IN(SELECT id FROM due)
 UNION ALL SELECT 'recovery_events_preserved',count(*) FROM public.recovery_events WHERE org_id IN(SELECT id FROM due)
 UNION ALL SELECT 'active_jobs_hold',count(*) FROM public.audit_job_runs WHERE org_id IN(SELECT id FROM due) AND status IN('queued','running')
 UNION ALL SELECT 'contract_lines_preserved',count(*) FROM public.contract_line_calculations WHERE org_id IN(SELECT id FROM due)
)
SELECT item,n FROM counts ORDER BY item;
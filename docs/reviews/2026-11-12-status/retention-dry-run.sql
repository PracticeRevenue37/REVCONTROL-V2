-- SELECT ONLY; review clock from Fiza's message. No log, object or row writes.
WITH candidates AS (
 SELECT o.id, greatest(f.last_upload,r.last_release) cutoff_from
 FROM public.organizations o
 CROSS JOIN LATERAL(SELECT max(created_at) last_upload FROM public.files WHERE org_id=o.id) f
 CROSS JOIN LATERAL(SELECT max(published_at) last_release FROM public.reports WHERE org_id=o.id) r
 WHERE NOT coalesce(o.is_internal,false) AND NOT coalesce(o.is_client,false)
 AND NOT coalesce(o.is_test,false) AND o.phi_purged_at IS NULL AND f.last_upload IS NOT NULL
 AND greatest(f.last_upload,r.last_release)<timestamptz '2026-11-12 09:22:00+00'-interval '90 days'
), due AS (
 SELECT c.* FROM candidates c
 WHERE NOT EXISTS(SELECT 1 FROM public.audit_runs a WHERE a.org_id=c.id AND a.status IN ('queued','running','scoring','awaiting_notes','qa_pending'))
 AND NOT EXISTS(SELECT 1 FROM public.files f WHERE f.org_id=c.id AND f.status IN ('parsing','quarantined'))
)
SELECT 'due_prospects' item,count(*) rows FROM due
UNION ALL SELECT 'active_work_held',count(*) FROM candidates WHERE id NOT IN(SELECT id FROM due)
UNION ALL SELECT 'files',count(*) FROM public.files WHERE org_id IN(SELECT id FROM due)
UNION ALL SELECT 'chart_notes',count(*) FROM public.chart_notes WHERE org_id IN(SELECT id FROM due)
UNION ALL SELECT 'remits_preserved',count(*) FROM public.remits WHERE org_id IN(SELECT id FROM due)
UNION ALL SELECT 'denials_preserved',count(*) FROM public.denials WHERE org_id IN(SELECT id FROM due)
UNION ALL SELECT 'appeals_preserved',count(*) FROM public.appeals WHERE org_id IN(SELECT id FROM due)
UNION ALL SELECT 'recovery_preserved',count(*) FROM public.recovery_ledger WHERE org_id IN(SELECT id FROM due);

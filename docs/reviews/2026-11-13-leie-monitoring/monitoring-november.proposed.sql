-- REVIEW ONLY / NOT APPLIED. Append to ../2026-11-12-ledger-monthly/cron.proposed.sql after the CREATE TABLE.
-- November 2026 was already dispatched by the old monitoring-monthly schedule: run 4a75fcf0 (October data),
-- created 2026-11-03 06:00:05 UTC, the only monitoring run this month.
INSERT INTO public.monitoring_dispatch_months(dispatch_month,completed_at,runs_enqueued)
VALUES('2026-11-01','2026-11-03 06:00:05.140837+00',1)
ON CONFLICT (dispatch_month) DO NOTHING;
-- Undo: DELETE FROM public.monitoring_dispatch_months WHERE dispatch_month='2026-11-01' AND runs_enqueued=1;

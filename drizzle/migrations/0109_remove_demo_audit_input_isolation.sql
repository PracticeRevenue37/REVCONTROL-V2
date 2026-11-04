-- Demo data is deleted, the demo builder is disabled, and no engine or app code reads audit_inputs (engines use plain tables since 0096). Remove the unused isolation views.
DROP VIEW audit_inputs.v_audit_lines;
DROP VIEW audit_inputs.remits;
DROP VIEW audit_inputs.denials;
DROP VIEW audit_inputs.claim_lines;
DROP VIEW audit_inputs.claims;
DROP VIEW audit_inputs.ar_snapshots;
DROP SCHEMA audit_inputs;
COMMENT ON TABLE public.summit_demo_batches IS 'DEPRECATED: demo builder disabled; future demos use separate organizations.';
COMMENT ON COLUMN public.claims.demo_batch_id IS 'DEPRECATED: demo builder disabled; always null.';
COMMENT ON COLUMN public.ar_snapshots.demo_batch_id IS 'DEPRECATED: demo builder disabled; always null.';
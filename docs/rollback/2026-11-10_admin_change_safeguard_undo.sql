-- UNAPPLIED rollback, one transaction. Retain consumed-proof history and audit/outbox evidence.
DROP TRIGGER IF EXISTS audit_configuration_change ON public.engine_settings;
DROP TRIGGER IF EXISTS audit_configuration_change ON public.feature_flags;
REVOKE ALL ON FUNCTION public.admin_set_setting_reviewed(text,jsonb,text,boolean,boolean,timestamptz),public.admin_save_feature_flag_reviewed(text,boolean,integer,uuid[],text) FROM authenticated;
-- Live ACL capture 16:39UTC: both legacy functions had authenticated EXECUTE.
GRANT EXECUTE ON FUNCTION public.admin_set_setting(text,jsonb),public.admin_save_feature_flag(text,boolean,integer,uuid[]) TO authenticated;
-- Retain new functions/tables server-only. Revert reviewed callers with this rollback.
-- REVIEW ONLY. Live catalog capture 2026-11-12, Fiza 10:46 UTC request. NOT APPLIED.
BEGIN;
ALTER POLICY "security_session_max" ON "public"."action_items"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ai_reviews"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ar_snapshots"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."audit_log"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."audit_runs"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."baa_agreements"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."chart_notes"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."claim_lines"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."claims"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."column_mappings"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "locality_reference_read" ON "public"."contract_medicare_rates"
  USING ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."conversion_events"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."cpt_frequency"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."crm_sync_log"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."deletion_requests"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."denials"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."education_sessions"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."email_outbox"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."engine_job_attempts"
  USING ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."engine_jobs"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "enterprise_clients_read" ON "public"."enterprise_clients"
  USING (((select public.security_session_valid()) AND (is_member(org_id) OR enterprise_member(group_id) OR enterprise_member(partner_id))));
ALTER POLICY "security_session_max" ON "public"."exclusion_checks"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "flags_admin_read" ON "public"."feature_flags"
  USING (((select public.security_session_valid()) AND is_admin() AND internal_aal_ok()));
ALTER POLICY "security_session_max" ON "public"."fee_schedules"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."files"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."findings"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."fix_templates"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."help_articles"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."invitations"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."locations"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."npi_lookups"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."org_assignments"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "organization_sso_read" ON "public"."organization_sso"
  USING (((select public.security_session_valid()) AND is_member(org_id)));
ALTER POLICY "security_session_max" ON "public"."organizations"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "partner_brand_read" ON "public"."partner_brands"
  USING ((enterprise_member(account_id) OR (EXISTS ( SELECT 1
   FROM enterprise_clients c
  WHERE ((c.partner_id = partner_brands.account_id) AND is_member(c.org_id) AND (select public.security_session_valid()))))));
ALTER POLICY "security_session_max" ON "public"."payers"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "regression_admin_read" ON "public"."prompt_regressions"
  USING ((is_admin() AND (select public.security_session_valid())));
ALTER POLICY "security_session_max" ON "public"."prompt_versions"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."provider_locations"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."provider_scores"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."providers"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "qa_session_read" ON "public"."qa_review_sessions"
  USING (((select public.security_session_valid()) AND is_internal_reviewer() AND is_member(org_id) AND ((coder_id = auth.uid()) OR is_admin())));
ALTER POLICY "security_session_max" ON "public"."qa_reviews"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."questionnaire_questions"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."questionnaire_responses"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ref_carc_rarc"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ref_datasets"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ref_em_benchmarks"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ref_hcpcs"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ref_icd10"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ref_lcd_codes"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ref_leie"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ref_mpfs"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ref_ncci_mue"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."ref_ncci_ptp"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "releases_signed_in_read" ON "public"."release_notes"
  USING (((select public.security_session_valid()) AND feature_enabled('release_notes'::text, ( SELECT profiles.org_id
   FROM profiles
  WHERE (profiles.id = auth.uid())))));
ALTER POLICY "security_session_max" ON "public"."remits"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."reports"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."sample_encounters"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."security_events"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."security_login_state"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."security_rate_buckets"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."security_revoked_sessions"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."security_session_proofs"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."specialty_rules"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."staff_roster"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."support_messages"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."support_tickets"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."system_connection_requests"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
COMMIT;

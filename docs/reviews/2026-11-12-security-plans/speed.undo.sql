-- REVIEW ONLY. Live catalog capture 2026-11-12, Fiza 10:46 UTC request. NOT APPLIED.
BEGIN;
ALTER POLICY "security_session_max" ON "public"."action_items"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ai_reviews"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ar_snapshots"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."audit_log"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."audit_runs"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."baa_agreements"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."chart_notes"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."claim_lines"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."claims"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."column_mappings"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "locality_reference_read" ON "public"."contract_medicare_rates"
  USING (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."conversion_events"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."cpt_frequency"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."crm_sync_log"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."deletion_requests"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."denials"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."education_sessions"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."email_outbox"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."engine_job_attempts"
  USING (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."engine_jobs"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "enterprise_clients_read" ON "public"."enterprise_clients"
  USING ((security_session_valid() AND (is_member(org_id) OR enterprise_member(group_id) OR enterprise_member(partner_id))));
ALTER POLICY "security_session_max" ON "public"."exclusion_checks"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "flags_admin_read" ON "public"."feature_flags"
  USING ((security_session_valid() AND is_admin() AND internal_aal_ok()));
ALTER POLICY "security_session_max" ON "public"."fee_schedules"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."files"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."findings"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."fix_templates"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."help_articles"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."invitations"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."locations"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."npi_lookups"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."org_assignments"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "organization_sso_read" ON "public"."organization_sso"
  USING ((security_session_valid() AND is_member(org_id)));
ALTER POLICY "security_session_max" ON "public"."organizations"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "partner_brand_read" ON "public"."partner_brands"
  USING ((enterprise_member(account_id) OR (EXISTS ( SELECT 1
   FROM enterprise_clients c
  WHERE ((c.partner_id = partner_brands.account_id) AND is_member(c.org_id) AND security_session_valid())))));
ALTER POLICY "security_session_max" ON "public"."payers"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "regression_admin_read" ON "public"."prompt_regressions"
  USING ((is_admin() AND security_session_valid()));
ALTER POLICY "security_session_max" ON "public"."prompt_versions"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."provider_locations"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."provider_scores"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."providers"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "qa_session_read" ON "public"."qa_review_sessions"
  USING ((security_session_valid() AND is_internal_reviewer() AND is_member(org_id) AND ((coder_id = auth.uid()) OR is_admin())));
ALTER POLICY "security_session_max" ON "public"."qa_reviews"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."questionnaire_questions"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."questionnaire_responses"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ref_carc_rarc"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ref_datasets"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ref_em_benchmarks"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ref_hcpcs"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ref_icd10"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ref_lcd_codes"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ref_leie"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ref_mpfs"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ref_ncci_mue"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."ref_ncci_ptp"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "releases_signed_in_read" ON "public"."release_notes"
  USING ((security_session_valid() AND feature_enabled('release_notes'::text, ( SELECT profiles.org_id
   FROM profiles
  WHERE (profiles.id = auth.uid())))));
ALTER POLICY "security_session_max" ON "public"."remits"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."reports"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."sample_encounters"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."security_events"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."security_login_state"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."security_rate_buckets"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."security_revoked_sessions"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."security_session_proofs"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."specialty_rules"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."staff_roster"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."support_messages"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."support_tickets"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
ALTER POLICY "security_session_max" ON "public"."system_connection_requests"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
COMMIT;

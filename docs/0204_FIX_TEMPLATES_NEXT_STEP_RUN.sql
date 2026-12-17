-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 204 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798029092601 THEN RAISE EXCEPTION 'STOP: apply 0203 first (204 journal rows, last created_at 1798029092601)'; END IF;
END $journal$;

-- 0204: fix_templates only. Preflight stops if the fallback rows or the unique key differ from what this file expects.
DO $preflight$ BEGIN
  IF to_regclass('public.fix_templates') IS NULL THEN RAISE EXCEPTION 'STOP: fix_templates is missing'; END IF;
  IF (SELECT count(*) FROM public.fix_templates WHERE (engine = 'modifiers' AND category = '*') OR (engine = 'hygiene' AND category = '*')) <> 2 THEN RAISE EXCEPTION 'STOP: expected one modifiers/* and one hygiene/* fallback row'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.fix_templates'::regclass AND contype IN ('p', 'u') AND pg_get_constraintdef(oid) LIKE '%(engine, category)%') THEN RAISE EXCEPTION 'STOP: fix_templates has no unique key on (engine, category)'; END IF;
END $preflight$;

-- 0204: Next step text per finding category (fix_templates only).
-- Neutral engine-level fallbacks for modifiers and hygiene, so no category borrows another category's advice.
-- Exact templates for every engine/category the engines write that had no fix_templates row.
-- Inserts use DO NOTHING: a row a reviewer already edited is kept. No engine logic, grants, findings, report or audit math change.
UPDATE public.fix_templates
   SET text = 'Check each modifier against the payer rule, the CMS guideline and the note before billing.', updated_at = now()
 WHERE engine = 'modifiers' AND category = '*';

UPDATE public.fix_templates
   SET text = 'Review the flagged claim lines and correct the billing workflow that produced them.', updated_at = now()
 WHERE engine = 'hygiene' AND category = '*';

INSERT INTO public.fix_templates (engine, category, text) VALUES
  ('modifiers', 'global_period', 'Routine post-operative care inside the global period is included in the procedure payment. Bill an unrelated E/M in the global period with modifier 24, or an unrelated procedure with modifier 79, only when the note supports it.'),
  ('modifiers', 'mod25_rate', 'Audit a sample of modifier 25 visits for a separately documented service; remove modifier 25 where the E/M was not separate.'),
  ('hygiene', 'timely_filing_risk', 'Submit claims before the payer filing limit: review unsubmitted and aged claims weekly and send the ones closest to the deadline first.'),
  ('hygiene', 'duplicate_lines', 'Block duplicate charge lines in the practice management system and review each flagged duplicate before the claim is submitted.'),
  ('hygiene', 'pos_mismatch', 'Correct the place-of-service code to match where the service was delivered, and fix the location setup in the practice management system.'),
  ('hygiene', 'rendering_npi', 'Add a valid rendering provider NPI to each claim and check the provider file before billing.'),
  ('hygiene', 'charge_lag', 'Enter charges on the day of service and review charge lag by provider each week.'),
  ('ncci', 'mue', 'Correct the units on each line to the CMS MUE limit per patient per day, and scrub units before submission.'),
  ('ncci', 'ptp_indicator_0', 'These code pairs cannot be billed together on the same date with any modifier. Bill only the column 1 code.'),
  ('icd10', 'invalid_dx', 'Replace invalid or retired ICD-10-CM codes with valid codes for the date of service, and update the code set in the practice management system.'),
  ('icd10', 'missing_dx', 'Link a diagnosis to every billed line before the claim is submitted.'),
  ('icd10', 'unspecified_dx', 'Document the specificity the diagnosis allows (for example laterality, type or stage) so codes are not left unspecified.'),
  ('denials', 'denial_rate', 'Compare the denial rate by payer and provider each month, and address the top reason codes with front-end edits and authorization checks.'),
  ('denials', 'recoverable', 'Appeal the recoverable denials first, starting with those closest to the appeal deadline, and track each appeal in the appeals log.'),
  ('denials', 'staff_roster', 'Confirm each rendering provider is on the current payer roster and update the roster when staff change.'),
  ('ar', 'days_in_ar', 'Work the oldest balances first and review days in A/R against the practice target every month.'),
  ('ar', 'net_collection_rate', 'Compare payments to allowed amounts by payer, follow up on underpaid contracts, and review write-offs that are not contractual.'),
  ('ar', 'aged_ar', 'Work balances over 60 days first: contact the payer on each aged claim and confirm its status.'),
  ('ar', 'ar_over_90', 'Work balances over 90 days first: send appeals or corrected claims where a payer is holding the claim, and send uncollectible balances to write-off review.'),
  ('em_distribution', 'em_high', 'Review high-level E/M visits against the documented history, exam and medical decision making; correct codes the note does not support and coach providers on leveling.'),
  ('em_distribution', 'em_low', 'Review E/M levels below the peer benchmark. Bill the level the existing note supports, and coach providers on documenting medical decision making.'),
  ('enrollment', 'missing_npi', 'Add the rendering and billing NPI to each provider record and claim before billing.'),
  ('enrollment', 'npi_not_found', 'Verify each NPI in the NPPES registry and correct any NPI that does not match the provider.'),
  ('enrollment', 'npi_inactive', 'Check each NPI status in NPPES, stop billing under an inactive NPI, and update the provider record.'),
  ('enrollment', 'taxonomy_mismatch', 'Match the taxonomy code on each claim to the provider NPPES and payer enrollment record.'),
  ('enrollment', 'location_mismatch', 'Match each service location address and NPI to the payer enrollment record.'),
  ('enrollment', 'name_mismatch', 'Match the provider legal name on the claim to the NPPES and payer enrollment record.'),
  ('enrollment', 'pecos', 'Confirm each ordering or referring provider is enrolled and active in PECOS before billing Medicare.'),
  ('enrollment', 'credentialing_denials', 'Finish payer credentialing and effective dates before a provider sees patients under that payer.'),
  ('enrollment', 'pre_enrollment_visits', 'Hold claims for visits before the provider payer effective date, and confirm the effective date with the payer.'),
  ('exclusion', 'confirmed_match', 'Stop billing for the excluded person now, hold claims that list them, and review refund exposure with counsel.'),
  ('exclusion', 'pending_review', 'Compare each possible LEIE or SAM match against name, date of birth and NPI, then clear or confirm it in the screening log.'),
  ('workflow', 'risk_score', 'Assign an owner and a due date to each high-risk front-desk control from the questionnaire, and recheck the score after the fixes.'),
  ('underpayment', 'underpaid_cpt', 'Send the underpaid lines to the payer for reprocessing at the contracted rate, and correct the fee schedule if the payer rate differs.'),
  ('underpayment', 'other', 'Review each underpaid line against the contract and send the lines paid below it to the payer for reprocessing.'),
  ('chart_review', 'diagnosis', 'Document the diagnosis in the note that supports each billed code, including its status and specificity.'),
  ('chart_review', 'em_level', 'Document the history, exam and medical decision making that support the billed E/M level.'),
  ('chart_review', 'modifier', 'Document the reason for each modifier in the note, such as a separate or distinct service.'),
  ('chart_review', 'procedure', 'Document the procedure details (site, extent, and time where required) so the billed code matches the service.'),
  ('chart_review', 'documentation_gap', 'Document the missing elements the audit flagged in the note before the claim is billed or amended.'),
  ('specialty', 'cosmetic_vs_medical', 'Bill benign lesion removal to insurance only when the note documents a medical reason (for example irritation, bleeding or inflammation) with the matching diagnosis; otherwise treat it as cosmetic and patient-paid, with a signed waiver.'),
  ('specialty', 'repair_size_review', 'Add the lengths of repairs of the same type and anatomic group, and bill the one repair code that matches the documented total length and site.'),
  ('specialty', 'units_17003', 'Bill 17000 for the first premalignant lesion and 17003 for lesions 2-14 (up to 13 units); for 15 or more lesions bill 17004 alone.')
ON CONFLICT (engine, category) DO NOTHING;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('f895067ac5d33e440b88fe441e8871fb9c4a8a3abb5001f788ed17d53f80c3c3', 1798115492601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
-- Deletes only the rows 0204 inserted: engine, category AND the exact 0204 text. Rows skipped by DO NOTHING are never matched.
BEGIN;
UPDATE public.fix_templates SET text = 'Audit a sample of modifier 25 visits for separate documentation.', updated_at = now() WHERE engine = 'modifiers' AND category = '*' AND text = 'Check each modifier against the payer rule, the CMS guideline and the note before billing.';
UPDATE public.fix_templates SET text = 'Fix charge-entry workflow and add duplicate checks.', updated_at = now() WHERE engine = 'hygiene' AND category = '*' AND text = 'Review the flagged claim lines and correct the billing workflow that produced them.';
DELETE FROM public.fix_templates WHERE (engine, category, text) IN (('modifiers', 'global_period', 'Routine post-operative care inside the global period is included in the procedure payment. Bill an unrelated E/M in the global period with modifier 24, or an unrelated procedure with modifier 79, only when the note supports it.'),('modifiers', 'mod25_rate', 'Audit a sample of modifier 25 visits for a separately documented service; remove modifier 25 where the E/M was not separate.'),('hygiene', 'timely_filing_risk', 'Submit claims before the payer filing limit: review unsubmitted and aged claims weekly and send the ones closest to the deadline first.'),('hygiene', 'duplicate_lines', 'Block duplicate charge lines in the practice management system and review each flagged duplicate before the claim is submitted.'),('hygiene', 'pos_mismatch', 'Correct the place-of-service code to match where the service was delivered, and fix the location setup in the practice management system.'),('hygiene', 'rendering_npi', 'Add a valid rendering provider NPI to each claim and check the provider file before billing.'),('hygiene', 'charge_lag', 'Enter charges on the day of service and review charge lag by provider each week.'),('ncci', 'mue', 'Correct the units on each line to the CMS MUE limit per patient per day, and scrub units before submission.'),('ncci', 'ptp_indicator_0', 'These code pairs cannot be billed together on the same date with any modifier. Bill only the column 1 code.'),('icd10', 'invalid_dx', 'Replace invalid or retired ICD-10-CM codes with valid codes for the date of service, and update the code set in the practice management system.'),('icd10', 'missing_dx', 'Link a diagnosis to every billed line before the claim is submitted.'),('icd10', 'unspecified_dx', 'Document the specificity the diagnosis allows (for example laterality, type or stage) so codes are not left unspecified.'),('denials', 'denial_rate', 'Compare the denial rate by payer and provider each month, and address the top reason codes with front-end edits and authorization checks.'),('denials', 'recoverable', 'Appeal the recoverable denials first, starting with those closest to the appeal deadline, and track each appeal in the appeals log.'),('denials', 'staff_roster', 'Confirm each rendering provider is on the current payer roster and update the roster when staff change.'),('ar', 'days_in_ar', 'Work the oldest balances first and review days in A/R against the practice target every month.'),('ar', 'net_collection_rate', 'Compare payments to allowed amounts by payer, follow up on underpaid contracts, and review write-offs that are not contractual.'),('ar', 'aged_ar', 'Work balances over 60 days first: contact the payer on each aged claim and confirm its status.'),('ar', 'ar_over_90', 'Work balances over 90 days first: send appeals or corrected claims where a payer is holding the claim, and send uncollectible balances to write-off review.'),('em_distribution', 'em_high', 'Review high-level E/M visits against the documented history, exam and medical decision making; correct codes the note does not support and coach providers on leveling.'),('em_distribution', 'em_low', 'Review E/M levels below the peer benchmark. Bill the level the existing note supports, and coach providers on documenting medical decision making.'),('enrollment', 'missing_npi', 'Add the rendering and billing NPI to each provider record and claim before billing.'),('enrollment', 'npi_not_found', 'Verify each NPI in the NPPES registry and correct any NPI that does not match the provider.'),('enrollment', 'npi_inactive', 'Check each NPI status in NPPES, stop billing under an inactive NPI, and update the provider record.'),('enrollment', 'taxonomy_mismatch', 'Match the taxonomy code on each claim to the provider NPPES and payer enrollment record.'),('enrollment', 'location_mismatch', 'Match each service location address and NPI to the payer enrollment record.'),('enrollment', 'name_mismatch', 'Match the provider legal name on the claim to the NPPES and payer enrollment record.'),('enrollment', 'pecos', 'Confirm each ordering or referring provider is enrolled and active in PECOS before billing Medicare.'),('enrollment', 'credentialing_denials', 'Finish payer credentialing and effective dates before a provider sees patients under that payer.'),('enrollment', 'pre_enrollment_visits', 'Hold claims for visits before the provider payer effective date, and confirm the effective date with the payer.'),('exclusion', 'confirmed_match', 'Stop billing for the excluded person now, hold claims that list them, and review refund exposure with counsel.'),('exclusion', 'pending_review', 'Compare each possible LEIE or SAM match against name, date of birth and NPI, then clear or confirm it in the screening log.'),('workflow', 'risk_score', 'Assign an owner and a due date to each high-risk front-desk control from the questionnaire, and recheck the score after the fixes.'),('underpayment', 'underpaid_cpt', 'Send the underpaid lines to the payer for reprocessing at the contracted rate, and correct the fee schedule if the payer rate differs.'),('underpayment', 'other', 'Review each underpaid line against the contract and send the lines paid below it to the payer for reprocessing.'),('chart_review', 'diagnosis', 'Document the diagnosis in the note that supports each billed code, including its status and specificity.'),('chart_review', 'em_level', 'Document the history, exam and medical decision making that support the billed E/M level.'),('chart_review', 'modifier', 'Document the reason for each modifier in the note, such as a separate or distinct service.'),('chart_review', 'procedure', 'Document the procedure details (site, extent, and time where required) so the billed code matches the service.'),('chart_review', 'documentation_gap', 'Document the missing elements the audit flagged in the note before the claim is billed or amended.'),('specialty', 'cosmetic_vs_medical', 'Bill benign lesion removal to insurance only when the note documents a medical reason (for example irritation, bleeding or inflammation) with the matching diagnosis; otherwise treat it as cosmetic and patient-paid, with a signed waiver.'),('specialty', 'repair_size_review', 'Add the lengths of repairs of the same type and anatomic group, and bill the one repair code that matches the documented total length and site.'),('specialty', 'units_17003', 'Bill 17000 for the first premalignant lesion and 17003 for lesions 2-14 (up to 13 units); for 15 or more lesions bill 17004 alone.'));
DELETE FROM drizzle.__drizzle_migrations WHERE hash='f895067ac5d33e440b88fe441e8871fb9c4a8a3abb5001f788ed17d53f80c3c3' AND created_at=1798115492601;
COMMIT;
*/

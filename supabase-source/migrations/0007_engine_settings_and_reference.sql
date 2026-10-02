-- =====================================================================
-- Migration 0007: engine settings + SAMPLE reference data   (PRD 8, 14.4)
--
-- !!! The reference rows below are SMALL SAMPLES for synthetic testing,
-- !!! marked version 'SAMPLE-TEST'. They are NOT official CMS/OIG data.
-- !!! Before real use, load the full CMS NCCI, MPFS, ICD-10 and E/M
-- !!! utilization files with the refresh-* jobs (PRD 14.4).
-- Thresholds are PRD defaults; the coding lead must confirm them (PRD 17).
-- Safe to re-run.
-- =====================================================================

-- engine metrics (KPIs the report shows, e.g. denial rate by payer)
alter table engine_jobs add column if not exists metrics jsonb;

-- ---------- settings -------------------------------------------------
insert into engine_settings (key, value, description) values
 ('denials.high_rate_pct',        '10',   'Denial rate (lines) above this = high, for payers with enough lines'),
 ('denials.medium_rate_pct',      '5',    'Denial rate (lines) above this = medium'),
 ('denials.min_lines',            '50',   'Minimum lines per payer before a denial-rate flag'),
 ('denials.overturn_rate',        '0.5',  'Historical appeal overturn rate used for recoverable dollars'),
 ('denials.preventable_reduction','0.5',  'Share of preventable denials assumed avoidable in future'),
 ('ar.days_good',                 '35',   'Days in A/R under this = good'),
 ('ar.days_fair',                 '50',   'Days in A/R over this = finding'),
 ('ar.over90_target_pct',         '15',   'A/R over 90 days should be under this %'),
 ('ar.ncr_target_pct',            '96',   'Net collection rate target %'),
 ('ar.collectability_120',        '0.30', 'Assumed collectability of A/R over 120 days'),
 ('underpay.min_usd',             '2',    'Minimum $ variance per line'),
 ('underpay.min_pct',             '3',    'Minimum % variance per line'),
 ('em.diff_points',               '15',   'E/M top-2-level share difference vs benchmark (percentage points)'),
 ('em.min_lines',                 '50',   'Minimum E/M lines per provider'),
 ('modifiers.mod25_high_pct',     '80',   'Modifier 25 rate above this = flag for review'),
 ('hygiene.charge_lag_days',      '5',    'Median days DOS -> claim creation above this = flag'),
 ('hygiene.unspecified_pct',      '20',   'Share of lines with unspecified dx above this = flag')
on conflict (key) do nothing;

create or replace function public.get_setting(p_key text, p_default numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::numeric from engine_settings where key = p_key), p_default)
$$;

-- ---------- SAMPLE reference data (version SAMPLE-TEST) --------------
delete from ref_carc_rarc where version = 'SAMPLE-TEST';
insert into ref_carc_rarc (code, code_type, description, category, preventable, version) values
 ('1','CARC','Deductible amount','patient_resp',false,'SAMPLE-TEST'),
 ('2','CARC','Coinsurance amount','patient_resp',false,'SAMPLE-TEST'),
 ('3','CARC','Co-payment amount','patient_resp',false,'SAMPLE-TEST'),
 ('45','CARC','Charge exceeds fee schedule/maximum allowable','contractual',false,'SAMPLE-TEST'),
 ('27','CARC','Expenses incurred after coverage terminated','eligibility',true,'SAMPLE-TEST'),
 ('197','CARC','Precertification/authorization absent','prior_auth',true,'SAMPLE-TEST'),
 ('16','CARC','Claim lacks information needed for adjudication','missing_info',true,'SAMPLE-TEST'),
 ('97','CARC','Benefit included in another service already adjudicated','coding_bundling',true,'SAMPLE-TEST'),
 ('50','CARC','Not deemed a medical necessity','medical_necessity',true,'SAMPLE-TEST'),
 ('18','CARC','Exact duplicate claim/service','duplicate',true,'SAMPLE-TEST'),
 ('29','CARC','Time limit for filing has expired','timely_filing',true,'SAMPLE-TEST');

-- synthetic "Medicare" rates matching the test data (NOT real CMS rates)
delete from ref_mpfs where version = 'SAMPLE-TEST';
insert into ref_mpfs (year, locality, cpt, modifier, nonfacility_rate, facility_rate, global_days, mult_proc_indicator, version) values
 (2026,'SAMPLE','99202',null,73,73,'XXX','0','SAMPLE-TEST'),(2026,'SAMPLE','99203',null,112,112,'XXX','0','SAMPLE-TEST'),
 (2026,'SAMPLE','99204',null,167,167,'XXX','0','SAMPLE-TEST'),(2026,'SAMPLE','99205',null,220,220,'XXX','0','SAMPLE-TEST'),
 (2026,'SAMPLE','99212',null,57,57,'XXX','0','SAMPLE-TEST'),(2026,'SAMPLE','99213',null,91,91,'XXX','0','SAMPLE-TEST'),
 (2026,'SAMPLE','99214',null,128,128,'XXX','0','SAMPLE-TEST'),(2026,'SAMPLE','99215',null,180,180,'XXX','0','SAMPLE-TEST'),
 (2026,'SAMPLE','11102',null,105,105,'000','2','SAMPLE-TEST'),(2026,'SAMPLE','11103',null,60,60,'ZZZ','0','SAMPLE-TEST'),
 (2026,'SAMPLE','11104',null,128,128,'000','2','SAMPLE-TEST'),(2026,'SAMPLE','17000',null,68,68,'010','2','SAMPLE-TEST'),
 (2026,'SAMPLE','17003',null,6,6,'ZZZ','0','SAMPLE-TEST'),(2026,'SAMPLE','17004',null,150,150,'010','2','SAMPLE-TEST'),
 (2026,'SAMPLE','17110',null,115,115,'010','2','SAMPLE-TEST');

-- placeholder dermatology E/M benchmark (NOT real CMS utilization data)
delete from ref_em_benchmarks where version = 'SAMPLE-TEST';
insert into ref_em_benchmarks (year, specialty, cpt, share_pct, version) values
 (2026,'dermatology','99212',12,'SAMPLE-TEST'),(2026,'dermatology','99213',48,'SAMPLE-TEST'),
 (2026,'dermatology','99214',34,'SAMPLE-TEST'),(2026,'dermatology','99215',6,'SAMPLE-TEST');

-- sample PTP edits: minor procedure (col1) + E/M (col2), modifier indicator 1 (bypass with 25)
delete from ref_ncci_ptp where version = 'SAMPLE-TEST';
insert into ref_ncci_ptp (col1, col2, effective, deletion, modifier_indicator, rationale, version)
select p, e, '2020-01-01', null, 1, 'E/M bundled into minor procedure unless separately identifiable (modifier 25)', 'SAMPLE-TEST'
from unnest(array['11102','11104','17000','17110']) p, unnest(array['99212','99213','99214','99215']) e;

delete from ref_ncci_mue where version = 'SAMPLE-TEST';
insert into ref_ncci_mue (cpt, mue_value, mai, rationale, version) values
 ('11102',1,2,'Primary tangential biopsy: once per encounter','SAMPLE-TEST'),
 ('11104',1,2,'Primary punch biopsy: once per encounter','SAMPLE-TEST'),
 ('17000',1,2,'First premalignant lesion destruction','SAMPLE-TEST'),
 ('17003',13,3,'Lesions 2-14','SAMPLE-TEST'),
 ('17004',1,2,'15 or more lesions','SAMPLE-TEST');

-- sample ICD-10 rows for codes in the test data (stored without dots)
delete from ref_icd10 where version = 'SAMPLE-TEST';
insert into ref_icd10 (code, description, billable, effective, deletion, is_unspecified, version) values
 ('L570','Actinic keratosis',true,'2015-10-01',null,false,'SAMPLE-TEST'),
 ('L821','Other seborrheic keratosis',true,'2015-10-01',null,false,'SAMPLE-TEST'),
 ('L700','Acne vulgaris',true,'2015-10-01',null,false,'SAMPLE-TEST'),
 ('L400','Psoriasis vulgaris',true,'2015-10-01',null,false,'SAMPLE-TEST'),
 ('D225','Melanocytic nevi of trunk',true,'2015-10-01',null,false,'SAMPLE-TEST'),
 ('L309','Dermatitis, unspecified',true,'2015-10-01',null,true,'SAMPLE-TEST'),
 ('L989','Disorder of the skin and subcutaneous tissue, unspecified',true,'2015-10-01',null,true,'SAMPLE-TEST'),
 ('B079','Viral wart, unspecified',true,'2015-10-01',null,true,'SAMPLE-TEST'),
 ('D485','Neoplasm of uncertain behavior of skin',true,'2015-10-01',null,false,'SAMPLE-TEST')
on conflict (code) do nothing;

-- specialty rules as data (PRD 8.12) - definitions validated by coding lead before launch
insert into specialty_rules (specialty, rule_key, definition, severity, active, version) values
 ('dermatology','biopsy_primary_codes','{"primary":["11102","11104","11106"],"max_per_encounter":1}','medium',true,'1'),
 ('dermatology','premalignant_destruction','{"not_with":["17000","17003"],"code":"17004","max_units_17003":13}','medium',true,'1'),
 ('dermatology','benign_destruction','{"pair":["17110","17111"]}','medium',true,'1')
on conflict (specialty, rule_key, version) do nothing;

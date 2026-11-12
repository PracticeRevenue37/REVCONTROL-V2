# LEIE follow-up — 12 November 2026

No SQL applied, no reload, staging write, activation, or publication. Application parser code unchanged; only synthetic tests added.

## Official empty sentinels

`leieRows()` already accepts DOB, REINDATE and WAIVERDATE `00000000` as empty. Stored DOB/reinstatement date are null; waiver date is validated but not stored in the person DTO. NPI `0000000000` passes the ten-digit format and becomes null. EXCLDATE is different: it is required, so `00000000` correctly stops parsing.

Added four explicit tests in `tests/leie-validation.test.ts`: each of the three optional-date sentinel columns, plus all three zero dates and zero NPI together. Existing NPI-null assertion retained. No relaxation of malformed date/NPI checks.

## Business rows and staging

After validating the row, `leieRows()` increments businessRows and continues when BUSNAME is present and LASTNAME empty. Business rows never enter returned `rows`. `leieStart()` serializes only those person rows into saved JSON parts; `leieAdvance()` writes those parts to `ref_leie_staging`. Added a synthetic full-path test in `tests/leie-diagnostics.test.ts`: 1,000 people plus one business, source count1,001, business count1, saved and inserted person counts1,000, all person names valid; activation was not called. Database/storage/fetch all mocked in that test.

Thus the proposed activation `LEIE_ROW_INVALID` missing-last-name condition cannot fire on valid business rows produced by this import path. Malformed business rows still stop parsing before staging; direct manually inserted staging data is not covered by that guarantee.

## Current leie_activate grants

Live catalog read: `leie_activate(text,integer)`, owner postgres, ACL `{postgres=X/postgres,service_role=X/postgres}`.

- service_role: EXECUTE.
- postgres owner: EXECUTE (normal owner privilege).
- PUBLIC, anon, authenticated: no EXECUTE.

This is service-only for application callers. No grants changed. The proposed five-percent SQL remains unapplied.

## Official download / parse-only attempt

URL: https://oig.hhs.gov/exclusions/downloadables/UPDATED.csv

Verified HTTPS attempts using curl, Python requests and Bun all failed certificate-chain validation (`unable to verify the first certificate` / missing issuer). TLS verification was not disabled. No verified file was obtained; no sample or old file substituted.

Header OK: **not determined**. Total/person/business/distinct person counts: **not available**. No distinct-count comparison against80,583 claimed. Parse-only script would call only the actual `leieRows()` parser and deduplicate by the exact installed activation identity `(last_name, first_name, mid_name, dob, npi, excl_date)`; no storage/database methods are used.

## Verification

Focused tests:34 passed,0 failed (22 validation,12 diagnostics). Preview build log:build OK at09:38:17UTC. Full suite not run; earlier two migration-mirror failures remain outside this request. No real download parsing or SQL activation acceptance verified.

Files changed: the two test files above and this report. No parser, SQL, settings, flag, engine, or live-list changes. Official parse-only counts remain blocked by verified HTTPS download failure.
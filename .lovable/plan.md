# Easier onboarding for busy doctors

## What stays untouched
Audit math, scoring, report numbers, existing RLS policies, the BAA legal text and stored agreements, `uploads.accept_real`, the homepage. Nothing is published. No SQL is run on the connected database until you approve the migration text separately (step 0 below).

## What I confirmed while reading (read-only)
- The setup wizard is `src/pages/portal/Onboarding.tsx`; its ticks come from the database function `onboarding_status()`, where "providers" is done only if at least one provider row exists.
- The app already calls the NPPES registry (v2.1), but only during an audit run and only for provider status, not addresses. Nothing looks up the Group NPI at profile time.
- `organizations` has no address columns; addresses live only in `locations`.
- BAA: the "provider and staff signers" list exists only for Test practices with the `changes_0186` switch on. There, the database (`baa_accept_roster_0186`) requires one provider name, and requires staff names unless "This practice has no staff signers" is ticked. The list is saved inside the signed-agreement evidence and cannot be edited afterwards. For all other practices the BAA asks for no names list at all.
- 837 parsing reads rendering providers (NM1*82) per claim, but only the NPI at line level, and reads no service address, so a file cannot tell us which location a provider works at.
- Unmatched rendering providers today produce "Provider not found ... add them in Settings > Providers" and leave the claim without a provider.
- The database currently has 0 organizations, 0 providers, 0 locations, so the additive migration cannot collide with existing rows.

## Changes

### 1. Practice profile: Group NPI lookup
- New small server service `npi-lookup` (signed-in practice users only, check-digit validated, 5 second timeout, only the public NPI is sent). Returns organization name, practice-location address and primary taxonomy, or `found: false`.
- In the profile form, once a valid 10-digit Group NPI is typed, show a quiet "Found in the national registry" panel with name, address and specialty. Specialty is pre-selected only when the taxonomy maps cleanly to one of our specialties and the user has not already chosen one; the user can change it.
- Any failure, timeout or "not found" shows nothing and never blocks Save. Test NPIs simply find nothing.

### 2. Locations: first location pre-filled
- When the practice has no location yet and the registry returned an address, the Locations step opens the existing "Add location" form already filled (name "Main office", street, city, state, ZIP, place of service 11). The user presses Save to confirm, or edits first. Nothing is saved without that click.

### 3. Providers step optional
- Button "Skip – we'll add providers from your claim files" on the Providers step. The choice is remembered (new timestamp on the practice), so the step shows as done, the dashboard checklist stops nagging, and "Run my audit" is not blocked by it.
- Adding a provider by hand still works exactly as today.

### 4. BAA step: nothing typed twice
- Where the names list is shown (Test practices with the switch on): provider first/last name is pre-filled from the first provider entered, and staff rows are pre-filled from the staff list entered in the Providers step. All remain editable before signing.
- The provider name stays required, because the database rule and the saved agreement evidence require it. It is pre-filled, as you asked for the "legally required" case.
- Staff: I will not relabel "This practice has no staff signers" to "I'll add staff later". Ticking it records an empty staff list in the signed evidence, which cannot be amended later, so the new wording would promise something the agreement cannot do. Instead: the staff card in the Providers step (exclusion screening, already optional, already editable in Settings) gets the "I'll add staff later" wording, and the BAA staff rows are pre-filled from it. If you want the BAA checkbox reworded anyway, say so and I will change only the label.

### 5. Providers created from 837 files
- Before claims are matched, the parser collects rendering providers from NM1*82 (person, NPI qualifier XX) and calls a new database function that inserts those the practice does not have: active, not billing, marked as "from claim file", not yet reviewed.
- Idempotent: skipped when the practice already has any provider with that NPI (active or inactive, typed or auto-created); a partial unique index on practice + NPI for active providers backs this up. Insert only, so user-entered providers are never altered.
- Invalid check-digit NPIs are skipped (the existing provider rule would reject them). The billing/group NPI is never turned into a provider.
- Name: from the file when present; otherwise "Provider (NPI 1234567890)" for the user to correct.
- Location: linked to the practice's location only when it has exactly one; otherwise matched by Location NPI to the file's service facility NPI when present; otherwise left unlinked and flagged in review. The file carries nothing better.
- Dashboard: "We found N providers in your files – review" linking to Settings > Providers, where auto-found rows show a "From claim file" badge and a "Looks right" button that clears the notice.
- Side effect to know: claims that used to say "Provider not found" will now be attached to the new provider, so per-provider sections of a report get populated. No formula changes.

### 6. Tests
- `tests/npi-lookup.test.ts`: response mapping, taxonomy to specialty, not found, timeout and bad input never throw.
- `tests/onboarding-prefill.test.ts`: location pre-fill, BAA roster pre-fill (name splitting, 200 cap, invalid names dropped), skip logic.
- `tests/parsers.test.ts` (extend): rendering providers extracted from a synthetic 837, group NPI excluded, duplicates collapsed.
- `tests/sql/providers_from_claims.sql` (new) and `tests/sql/role_isolation_matrix.sql` (extend): idempotent on re-run, never updates existing rows, practice users cannot call the service-only function, another practice cannot skip or read.
- Then the full offline suite (Vitest, bun, Python) and a production build; I will report counts.

## Order of work
0. Write migration 0192 and show you the exact SQL. Apply only on your explicit "apply 0192". Until then the new code falls back to today's behaviour (the app already uses this pattern for missing functions).
1. Parts 1, 2 and 4 (no database change needed).
2. Parts 3 and 5 (need 0192).
3. Tests, build, report.

## Technical details

Additive migration `0192_onboarding_easier.sql` (mirrored byte-identical in `supabase-source/migrations`, journal updated):
- `organizations.providers_deferred_at timestamptz` (nullable).
- `providers.source text not null default 'manual' check (source in ('manual','claim_file'))`, `providers.reviewed_at timestamptz`.
- `create unique index providers_org_npi_active_uniq on providers (org_id, npi) where npi is not null and active is not false`.
- `defer_providers_step()`: security definer, practice owner of own org only, sets the timestamp.
- `add_providers_from_claims(p_org uuid, p_file uuid, p_rows jsonb)`: service role only, insert with `on conflict do nothing`, optional `provider_locations` link, returns count.
- `onboarding_status()` re-created with one changed line: providers = has a provider OR `providers_deferred_at is not null`. This is the only existing database object modified; no policy changes.

Files to change:
- `src/backend/fns/npi-lookup.server.ts` (new), `src/backend/fns/registry.server.ts`
- `src/lib/npi-registry.ts` (new, pure mapping helpers shared by server and tests)
- `src/components/practice/PracticeProfileForm.tsx`, `LocationsEditor.tsx`, `ProvidersEditor.tsx`, `StaffEditor.tsx`
- `src/pages/portal/Onboarding.tsx`, `Baa.tsx`, `Dashboard.tsx`
- `src/backend/fns/parse-file.server.ts` (collect + call before provider matching; nothing else)
- `src/lib/tours.ts` (step wording), `src/integrations/supabase/types.ts` only via regeneration after 0192
- `drizzle/migrations/0192_onboarding_easier.sql`, `drizzle/migrations/meta/_journal.json`, `supabase-source/migrations/0192_onboarding_easier.sql`
- Tests listed above; `docs/PROJECT_RECORD.md` and `AGENTS.md` (one rule each)

## Not included (say if you want them)
- Saving the registry result for reuse (it is looked up again on the Locations step; one extra public call).
- Creating providers from CSV claim files or 835 files (837 only, as requested).
- Looking up each new provider's real name in the registry.

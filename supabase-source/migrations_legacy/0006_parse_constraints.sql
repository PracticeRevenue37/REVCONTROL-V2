-- =====================================================================
-- Migration 0006: constraints the parser needs for de-duplication
-- (PRD 7 step 8: same claim number + line number + DOS replaces, never duplicates)
-- Safe to re-run.
-- =====================================================================

create unique index if not exists claims_org_claimno_dos_uq on claims (org_id, claim_number, dos);
create unique index if not exists claim_lines_claim_line_uq on claim_lines (claim_id, line_no);
create unique index if not exists remits_claim_line_uq      on remits (claim_line_id);
create unique index if not exists denials_claim_line_uq     on denials (claim_line_id);
create unique index if not exists payers_org_name_uq        on payers (org_id, lower(name));
create unique index if not exists ar_snap_uq                on ar_snapshots (org_id, as_of, payer_id, bucket);

-- charge lag check (8.11) needs the date the claim was created
alter table claims add column if not exists claim_created date;

-- Service role (used only inside Edge Functions) needs full table access.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

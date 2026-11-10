# Tester follow-up — November 2, 2026

## Verified

- DQ exact local PostgreSQL error: `42702 column reference "dos" is ambiguous` inside duplicate window partition. Published/preview logs had no DQ entry because this card did not report RPC errors; added fixed-code reporting. No false claim of finding it in hosted logs.
- Fixed only table aliases; unchanged duplicate classification, engine rules and dollars. Live privileged DQ endpoint returned HTTP 200, 1,913 lines, duplicate_line count 6. Genuine owner-session RPC not tested.
- Card text now “Duplicate claim line: 6”. Synthetic browser renders checked at 390/1024/1440; these are not live signed-in UI verification.
- User approved stopping new audit 42ad86d9 for cleanup. Run and unfinished jobs failed with QA cancellation; no new audit started.
- Scoped cleanup before/after: 1,444/1,940 -> 1,429/1,913 period claims/lines (2025-10-01–2026-09-15); 16 all-date TS claims removed; zero TS claims or named uploads remain. 15 authorized metadata rows and 15 storage objects removed (HTTP 200). Seven Oct 30 golden files retained. CLM claim checksum `600c045ff26897b1832279c6d0fb064e` and line checksum `b65194bce10ceb20f22a93db95522cbf` identical before/after. Golden fee source retained; duplicate-named fee source removed only as authorized.
- Alice 1111111111 and Bob 2222222222 both active, practice Dermatology.
- Direct-file SHA-256 preflight and server-verified locked hash binding; ZIP identical members skipped with “Same file already uploaded”; retries of the original file remain allowed. Bound hashes for seven retained Test files. No other practice's historical files scanned/backfilled.
- 50 MiB limit existed in security validator before this task, while registration retained 200 MiB. This was not adequately communicated. Keep temporary 50 MiB: whole-file byte/text/ZIP buffering is unsuitable for larger inputs. PROJECT_RECORD contains bounded streaming/staged-import plan; no streaming support built.

## Tests and limits

50 focused Vitest tests passed. Real installed PL/pgSQL function on a disposable local fixture: six cross-claim duplicates assertion passed after alias repair; pre-fix reproduced 42702. Two live hash-binding checks passed (self-reparse, malformed hash rejection). Latest preview build OK.
Genuine owner upload, racing ZIP ingestion, dark-mode and full accessibility not verified. Different-content direct-file names retain existing Replace/Keep both; ZIP child different-content names still auto Keep both and lack the requested interactive decision. Replace remains non-atomic and open. Historical non-Test file hashes were not populated.
No publication, new secret, email/Zoho action, engine SQL/math/view bypass/index performance change.

## Not ready to run

All 12 current-view/base engine comparisons remain unexecuted. Faithful disposable auth/storage/pgmq/cron/net stack plus reference snapshot and authoritative golden_expected.json are missing. Existing comparison SQL is proposed in tests/sql/tier1_view_equivalence.sql. Local DQ fixture cannot certify engine equivalence or Tiny timing. Do not remove demo isolation without approved equality evidence; do not start another audit yet.

## Files

src/lib/upload-checks.ts; src/components/upload/UploadCenter.tsx; src/components/quality/DataQuality.tsx; src/backend/fns/parse-file.server.ts; tests/upload-content-hash.test.ts; tests/upload-server-duplicate.test.ts; tests/sql/data_quality_function_alias_fixture.sql; docs/PROJECT_RECORD.md; docs/TIER1_EQUIVALENCE_PREPARATION.md; roadmap.md; AGENTS.md; generated integration types.
Migration drizzle 0093, mirrored source 0095. Exact applied SQL follows (nothing to rerun):

```sql
DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.data_quality_issues(uuid)'::regprocedure) INTO definition;
 definition := replace(definition, 'PARTITION BY patient_hash, dos, cpt, modifier_key, rendering_npi ORDER BY claim_number, claim_id', 'PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi ORDER BY n.claim_number, n.claim_id');
 definition := replace(definition, 'PARTITION BY patient_hash, dos, cpt, modifier_key, rendering_npi, claim_id ORDER BY id', 'PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi, n.claim_id ORDER BY n.id');
 definition := replace(definition, 'nullif(btrim(patient_hash)', 'nullif(btrim(m.patient_hash)');
 definition := replace(definition, 'nullif(btrim(rendering_npi)', 'nullif(btrim(m.rendering_npi)');
 definition := replace(definition, 'NOT (coalesce(modifiers,', 'NOT (coalesce(m.modifiers,');
 EXECUTE definition;
END $migration$;
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS content_sha256 text;
CREATE INDEX IF NOT EXISTS files_content_sha256_idx ON public.files(org_id, content_sha256) WHERE content_sha256 IS NOT NULL;
CREATE OR REPLACE FUNCTION public.bind_upload_content(p_file uuid, p_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f public.files; existing uuid;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501'; END IF;
 IF p_hash !~ '^[0-9a-f]{64}$' OR p_hash IS NULL THEN RAISE EXCEPTION 'Invalid content hash'; END IF;
 SELECT * INTO f FROM public.files WHERE id=p_file;
 IF NOT FOUND THEN RAISE EXCEPTION 'File not found'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(f.org_id::text || p_hash,0));
 SELECT id INTO existing FROM public.files WHERE org_id=f.org_id AND id<>p_file AND content_sha256=p_hash AND status IN ('uploaded','quarantined','parsing','parsed','needs_mapping') ORDER BY created_at,id LIMIT 1;
 IF existing IS NOT NULL THEN RETURN existing; END IF;
 UPDATE public.files SET content_sha256=p_hash WHERE id=p_file;
 RETURN p_file;
END $$;
REVOKE ALL ON FUNCTION public.bind_upload_content(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bind_upload_content(uuid,text) TO service_role;
```

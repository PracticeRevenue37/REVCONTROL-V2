# BAA PDF fidelity — repository-only result

## Completed
- The existing `baaPdf` renderer now embeds licensed DejaVu Sans regular/bold using `@pdf-lib/fontkit` 1.1.1. Fonts are bundled as bytes, not fetched at runtime. ASCII stripping is removed; unsupported characters fail closed rather than silently disappearing.
- Canonical legal text and SHA-256 remain unchanged: `91de0aff019b9bca64466509b1c2bbae2a421f3ba0f50af76df6657b5e177bb0`.
- Client and server share signature matching: `/s/Name`, `/s/ Name`, and case variants are accepted only for the entered signer name. Existing installed acceptance SQL stores `'/s/ ' || btrim(p_signer)`; the handler retains the signer spelling. No migration needed.
- All 155 repository mirrors now have the exact applied filenames and bytes, numbered 0000–0154 without gaps/duplicates. Applied history starts at 0000, not 0001. Entire-set renaming was necessary to remove the one-number offset; `mirror-renames.json` lists every pair. Existing test references were updated.
- Applied `drizzle/migrations/`, `supabase/migrations/` and generated database types were not modified by this task. No SQL executed, settings/flags changed, hosted PDF read/written, email sent, reload/audit started, report released or publication requested.

## Synthetic PDF and exact lines
`synthetic-baa.pdf`: 8 pages, 40,515 bytes; SHA-256 `fc3ad3ebd9043401d58b5a6122c786c6f04c81f04a11590c3ffbaf11c59da722`.
Generated offline by `generate-sample.ts` through the fixed application renderer using `tests/fixtures/baa-sample.ts`. `synthetic-baa.txt` contains extracted text.

```text
Business Associate Agreement — UControl Billing Practice
Analysis Tool
1. "Protected Health Information" or "PHI" has the meaning in 45 C.F.R. § 160.103,
3. "De-identified Data" means information de-identified under 45 C.F.R. § 164.514(a)–
(b), which is not PHI.
```

The fidelity regression compares every canonical prose character in order after removing layout whitespace only; it separately checks every literal signature cell and synthetic filled values. Placeholders are filled, not printed literally; layout line breaks/tabs are not legal-content substitutions. Direct assertions cover §, — and –. Canonical fingerprint tests remain unchanged.

### Visual PDF QA (PDF skill)
Rendered and viewed all eight final pages and checked word bounding boxes with Poppler: no out-of-page words, missing glyphs, clipping, overlap or blank pages found in final pass. Found an orphaned “Signature record” heading in the first render; moved it with following lines to the next page. Kept the original 14pt title while allowing wrapping so the wider embedded font cannot clip it. `pdffonts` confirms both fonts embedded with Unicode maps. Extraction consumes the input buffer; sample byte-size logging was corrected to capture size before extraction (the file itself was never empty).

## Reported 2026-05 label
It is not the current BAA version: source and synthetic page show `2026-11-10`. Searched source/public assets and inspected BAA, onboarding and portal layout. No obsolete BAA `2026-05` label exists in this repository. The only current UI match is an unrelated chart-upload filename example (`ACCT1234_2026-05-18.pdf`), which was left unchanged. No historical agreement version was removed. The originally observed label's origin remains unverified; it may belong to an older served page, but that is not proven.

## Checks
- Vitest: **959 passed, 14 skipped, 0 failed** across 148 files.
- Bun parser/security/golden runner: **6 passed, 5 skipped, 0 failed**.
- Python staging-helper unit tests: **6 passed, 0 failed**.
- Total local automated suite: **971 passed, 19 skipped, 0 failed**.
- Synthetic browser flow: **3/3**, 390/1024/1440 light; filled form, case/no-space signature, existing verification dialog, accept/store intercepts, signed-state readback, current version and no overflow; zero page errors. Every account/data request was intercepted; this is not genuine hosted acceptance. No actual email or PDF storage occurred.
- Task-file lint: **0 errors, 1 existing hook-dependency warning** on the BAA redirect effect; left unchanged to avoid altering navigation semantics.
- Preview compilation log: latest entry **build OK**, 12:44:47 UTC. No manual build/typecheck was run; no production deployment was tested.
- Mirror equivalence: **155/155**, exact names and bytes, 0000–0154.

The 19 skips comprise five database golden cases and fourteen existing conditional Vitest cases. Disposable database/RLS tests, genuine hosted signing/provider delivery, full theme/accessibility certification and exact deployed-artifact parity were not verified; no live test substitute was used.

## Fresh read-only operational checks
- `uploads.accept_real = false`.
- Email **2186**: `status=sent`, `attempts=1`, `error=NULL`, `sent_at=2026-11-12 12:17:06.420+00`. This does not prove inbox receipt or the attachment's bytes.
- No currently due pending/failed email rows with attempts <3.
- No queued/running reference reloads.
- Run `8af1b3f4-387b-410a-bc96-a096a0116e54`: Tier1 `qa_pending`; its report `published_at=NULL`.
- Summit's existing PDF was never loaded, regenerated, replaced or repaired in this task. Its previously missing recorded hash remains outside scope; after publication the strict existing-PDF verification will refuse that download until a separately approved repair records the hash.

## Files touched
Renderer and signature: `src/backend/fns/email-delivery.server.ts`, `src/backend/fns/baa-download.server.ts`, `src/pages/portal/Baa.tsx`, new `src/lib/baa-signature.ts`, `src/backend/fns/fonts/{baa-regular.ts,baa-bold.ts,LICENSE}`, package/lockfile.
Tests: new `baa-pdf-fidelity.test.ts`, `baa-signature.test.ts`, `fixtures/baa-sample.ts`; extended `baa-download.test.ts`, `migration-mirror-and-appeals-export.test.ts`, `phase1-fixes.test.ts`; updated migration paths in existing plan/upload/Tier2/ambiguity tests.
Repository: 155 mirror renames, root `AGENTS.md`, `roadmap.md`, this review directory and approved plan archive. `changes.diff`, `mirror-renames.json`, `test-results.txt`, and `next-publish-files.txt` provide exact evidence.

**SQL to run: none. Secrets needed: none. Nothing published or sent.**
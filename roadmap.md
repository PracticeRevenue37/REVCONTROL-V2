# Roadmap

- [x] 837P claim versions (in-file & cross-file, freq 7/8, history, no double-count) + CMS CLFS & vaccine reference codes + regression tests + proposed SQL (0182) + Retry list
- [ ] Apply migration 0182 (`docs/CLAIM_VERSIONS_AND_CLFS_VACCINES_PROPOSED_2026-12-01.sql`) — blocked waiting for Fiza's backup and `backup done. go`
- [x] Apply migration 0181 (Part B: 8 approved changes) with Fiza's 4 requested edits, mirror byte-for-byte to `supabase-source/migrations/`, run postcheck (practice profile save + legacy appeal row), and report results + changed lines
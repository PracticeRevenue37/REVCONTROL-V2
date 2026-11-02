# Tier 1 equivalence preparation

Status: **prepared procedure, not executed; no equivalence results claimed**.

- Disposable PostgreSQL 17.11 was initialized under `/tmp/revlens-equivalence`, localhost port 55439 only. No live data/database connection used for initialization.
- It is not yet a faithful application copy. Full source migrations require auth/storage and pgmq/cron/net services absent from standalone PostgreSQL. The existing CI setup uses a local service stack; Docker is unavailable here. Do not silently skip those migrations or certify a partial schema.
- The authoritative `golden_expected.json` attachment is not visible in either upload mount. Do not substitute obsolete `synthetic_data.zip`, regenerate different expected values, or edit the old fixture to manufacture 130/$861.02.
- `tests/sql/tier1_view_equivalence.sql` is the exact proposed rollback-only comparison SQL. It requires a faithful disposable schema, reference/cache snapshot and golden synthetic data first. It compares each engine's metrics and output multisets, preserving dollars, evidence and multiplicity; only generated IDs/timestamps are excluded where needed.
- Each arm is rolled back, including temporary function search-path changes. No worker, registry refresh, queue dispatch or outbound services are called. No live functions are altered.
- Captured skipped/empty branches must be reported as such, not full rule coverage. Array-order differences require investigation; a failed engine never becomes “identical”.
- Current-vs-base comparisons are limited to the no-demo golden case. Removing isolation universally also requires proving no demo-tagged/restoration-dependent rows remain or testing their intended visibility separately.
- Local timing does not establish Tiny timing. After approval/application, real Tiny per-engine and end-to-end timing must be measured separately, with bounded requests and stop-on-failure; the user starts the final audit herself.

| Engine | Current result | Base result | Identical |
|---|---|---|---|
| denials | Not executed | Not executed | Unverified |
| ar | Not executed | Not executed | Unverified |
| ncci | Not executed | Not executed | Unverified |
| underpayment | Not executed | Not executed | Unverified |
| em_distribution | Not executed | Not executed | Unverified |
| modifiers | Not executed | Not executed | Unverified |
| icd10 | Not executed | Not executed | Unverified |
| hygiene | Not executed | Not executed | Unverified |
| specialty | Not executed | Not executed | Unverified |
| exclusion | Not executed | Not executed | Unverified |
| enrollment | Not executed | Not executed | Unverified |
| workflow | Not executed | Not executed | Unverified |

No migration/index/view/engine change, live audit, new secret or publication occurred. Documentation and a proposed test procedure are the only project changes.
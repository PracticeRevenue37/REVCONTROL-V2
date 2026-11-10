# Chart-review candidate and model controls

## Verified findings

- Real uploads remain OFF; no switches were changed.
- Chart-review **v2 is already inactive**, uses `claude-sonnet-5-5`, and was created **5 November 2026**.
- **There is no prompt-text difference between v1 and v2.** Both bodies have MD5 `c348e27814ea6f9c616e9f44cf29d25f`. Use **v2**, not a new v4, as the comparison candidate. This is not a quality endorsement or promotion.
- Current Main source has a text input rather than a dropdown; the published screen may still show the older read-only control because publication remains forbidden. Update Main only.
- The current creation routine checks admin and logs creation, but permits activation via its argument and lacks a fresh two-step check and model allowlist. A dropdown alone cannot enforce the requested security.

## 1. Safe inactive-version creation

- Replace the new-version model field with the existing shared dropdown control, initially allowing Sonnet 5.5 only; default to that model instead of copying retiring v1's model. Existing versions remain immutable and unchanged.
- Require the existing authenticator flow before Create version.
- Present complete **unapplied SQL and captured rollback** replacing only `admin_create_prompt_version`: admin verification, fresh server-verified step-up, valid task/nonempty prompt/model validation, rejection of activation requests, serialized version numbering, always-inactive insertion, and existing hash-chain audit logging. Do not widen RLS or caller grants.
- Apply only after separate **SQL go** and backup verification under the house rules. Until installed, do not claim server-enforced creation is complete; gate unsafe creation if necessary.

## 2. Confirmed lifecycle warnings

- Show Sonnet 4.5: **retires 30 November 2026**.
- Show Sonnet 5.5: **not before 28 September 2027; exact retirement unannounced**.
- Link both to https://platform.claude.com/docs/en/about-claude/model-deprecations . Use the recorded Anthropic evidence; distinguish earliest bound from hard deadline. Do not apply held QA SQL or silently write retirement settings.
- Unknown-model warnings remain only for models without evidence.

## 3. Complete synthetic regression

- Adapt the existing runner to use exact hash-verified **v1/v2** snapshots; no v4 creation or database prompt writes.
- Preserve seed **20261110**, mixed batches of **25**, all **204 case identities**, strict tool output and omission of temperature; forced tool for v1, strict auto tool for Sonnet5.5.
- Preserve saved 50-case v1 evidence. Resume only when fixture, v1 prompt, order and request contract match; explicitly validate any checkpoint identity transition caused by changing the candidate from v4 to v2. Otherwise keep prior evidence separate rather than silently combining it.
- Finish v1 before v2, saving atomically after every case/batch. Continue individual failures; stop a model above 10% failures or pause for provider authorization/credits/rate limits. Nothing runs unattended after the turn ends.
- Report per-type TP/FP/TN/FN, precision/recall, invalid outputs and failures, complete usage-backed token cost, p95, and ten actual overcoded false positives with their model-stated reasons. Label partial results explicitly if blocked; never invent missing metrics.
- Use only supplied synthetic notes and the already-authorized direct Anthropic path, never patient charts or gateway chart processing.

## 4. Verification and closing report

- Add focused tests for allowed models, inactive-only policy, confirmed date/bound semantics, candidate selection and resume identity. Extend disposable role SQL checks for the creation routine; Docker-dependent acceptance stays blocked if unavailable, with no live test fallback.
- Verify the dropdown and warnings with synthetic browser interception, and distinguish this from genuine authenticated server acceptance.
- Report files changed, migrations applied (or none), tests, rollback, full/partial comparison results and blockers.
- Do not change engine SQL/math, active versions, reports, themes, switches, held QA SQL or publication.
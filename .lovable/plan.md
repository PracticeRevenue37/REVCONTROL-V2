# Offline-only GitHub Actions

## Changes
- Add `.github/workflows/offline-tests.yml`, named **Offline tests**, on every push and pull request, without branch or path filters.
- Run the complete Vitest suite and all three existing Bun suites, using the current runner split. Database-dependent cases remain explicitly skipped, not claimed as passes.
- Run the project type check as a separate job so test results remain visible even if types fail.
- Install from the frozen Bun lockfile; grant only repository read permission and do not persist checkout credentials. No secrets, database services, staging execution or AI requests in this automatic workflow.
- As requested, change the existing full CI and staging-migration workflows to manual-only. Preserve their checks, with manual-run context handling; they will not run on pushes or pull requests. Leave dependency security checks unchanged.

## Verification
- Add offline tests asserting both automatic triggers, runner coverage, type checking, no secret/database steps, and manual-only database workflows.
- Run the full offline Vitest and Bun suites and the existing offline Python checks locally. The harness checks application types; GitHub runs the workflow type-check command.
- Record the revised CI policy and explain that an offline pass does not prove database, staging or AI acceptance.

## Scope and results
- No application pages, tables, SQL, access policies, audit calculations, or published deployment changes. No new secrets.
- Results appear in the repository's **Actions → Offline tests** and the pull request's **Checks** tab.
- GitHub execution and repository branch-protection settings cannot be verified from the local checkout.

Awaiting your **go** before changing workflow code.
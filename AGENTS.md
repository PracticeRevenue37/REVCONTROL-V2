<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

- Routes wrap router-compat pages; coder paths are allowlisted, organization reads are server-gated. Why: preserve SPA and role isolation.
- Organization rows and summary share visibleOrganizations for test inclusion. Why: Table and pipeline must match the checkbox.
- Uploads validate bounded archives/Excel and org-scoped hashes; background ZIP members require the reviewed queue, one per worker call. Optional mapping and database deadlines remain unchanged. Why: prevent request-bound timeouts, unsafe containers and tenant bypass without changing engines.
- Backend source (migrations, edge functions) lives in supabase-source/, not supabase/. Why: keeps it from being applied or deployed to Lovable Cloud; the real backend is the user's own Supabase project.
- Web and print share Tier 2 cover figures from the saved payload; never merge findings without version-matched visit evidence. Why: estimates and audit history must remain intact.
- Audit Guide streams direct Anthropic with the summary key/active narrative model from src/routes/api/assistant.ts; session checks, disclosure guards, server-only usage and sessionStorage threads cleared on sign-out remain. Why: practice context must not reach a gateway.
- The shared visual palette is centralized in tailwind.config.js and loaded through src/styles.css; the standalone RCM report maps those roles through its own CSS variables. Why: the ported interface and printable document must share brand colors while preserving print layout.
- Appearance uses account cache/metadata and prepaint initialization; shared CSS scopes accents and keeps print light. Why: preferences must not alter PDFs or privileges.
- Shared CSS and contextual FlowContent style dashboard Button/LinkButton, including portals. Why: preserve handlers and public controls.
- Guided tours are defined in src/lib/tours.ts and run by src/components/tour/TourProvider.tsx (mounted in portal/admin layouts); steps target data-tour attributes, falling back to visible button/label text. Why: tour text stays editable in one file and missing targets skip safely.
- Published ReportPayload drives charts (charges/payments never stacked); DashboardWorkspace + screen-only workspace-theme.css give edge-to-edge styling and sticky nav; :has scopes root backgrounds. Why: truthful series, unchanged print.
- Homepage styling uses landing-scoped CSS roles; its hero preview takes figures from the fictional report payload via sample-hero-preview. Why: must not change other pages, and figures must match the sample.
- Audit Guide uses AI Elements, scoped portal tokens and shared AuditGuideOrb CSS; AI endpoint unchanged. Why: one identity preserves chat/navigation behaviour without restyling other pages.
- The removed admin funnel stays removed. Why: requested scope.
- Admin Control Center costs use completed measured run cohorts, configured prices and active coder time; narrative transport usage is reserved and recorded server-side without content; historical usage stays unknown. Preserve isolated CSS, admin/MFA gates and fresh-code actions. Why: no invented costs or widened access.
- Practice-to-staff help requests live in support_tickets/support_messages with RLS (practice users see own org; admin only sees all) and a shared SupportDesk component. Why: one help desk for both portals, no AI chat content stored.
- App email uses registered managed templates with shared fixed notice definitions, event idempotency and attachment/raw-content refusal; Gmail standby requires explicit enable and never retries uncertain managed sends. Why: privacy and duplicate safety must hold across callers.
- BAA email links to the authenticated BAA page; downloads still verify exact stored agreement bytes through baa-pdf.server.ts. Why: email carries no attachments and retained evidence is never regenerated.
- Authentication security uses server-verified session IDs, persistent atomic rate buckets, session-scoped step-up proofs, restrictive database session policies and shared sensitive-operation guards; practice MFA retains its separate preference. Why: client UI checks alone cannot enforce security and refreshed tokens must not extend session lifetime.
- File security is enforced at server ingestion and storage policy boundaries; retained reports use numeric-only aggregates, hash-chain verification runs server-side, and outbound disclosure failures log only fixed codes. Why: browser validation and presentation masking cannot protect PHI.
- Integration/Playwright/axe tests use guarded TEST_* targets, synthetic fixtures and user sessions; omit secrets and raw DOM from reports. Why: never test production or conceal permission failures.
- Advanced settings reuse existing services and explicitly mark unavailable controls. Why: never imply an unpersisted security or delivery change.
- Two-step sign-in rules (staff always, practice opt-in, 10-minute pending QR reuse) live in src/lib/mfa-policy.ts and are shared by login, guards, /mfa and settings cards. Why: one tested rule set for every sign-in path.
- Brand images share one CDN logo pointer and favicon uses its downscaled symbol; decorative hero artwork is separate. Why: keep branding consistent without replacing non-brand artwork.
- No MCP server is shipped (/mcp removed); re-adding one requires supported OAuth plus role/tenant authorization for any data-backed tool. Why: it served no feature and carried unpatched dependency alerts.
- Dependency security overrides must stay within consumer ranges; SheetJS comes from its official CDN tarball pinned to an exact version, and PDF/spreadsheet reader upgrades need before/after output comparison. Why: a scanner-clean lockfile must not break parsing or transport behavior.
- The soft-launch upload switch (engine_settings 'uploads.accept_real', read via uploads_open()) is enforced in register_file and the uploads storage policy, not only the UI. Why: blocking uploads must hold even for direct API calls.
- Environment values come from configuration (VITE_* in .env.<mode>, server secrets); unset APP_ENV means production. Non-production shows a banner, drops ad tags, allowlists email, skips CRM; staging seed/reset refuse production. Why: staging must never reach customers (docs/ENVIRONMENTS.md).
- Security headers live in src/lib/security-headers.ts and the control inventory in docs/SECURITY.md; update both together. Production script-src has no 'unsafe-inline' and uses a per-request nonce with 'strict-dynamic' (start.ts -> router ssr.nonce); the theme pre-paint script is hash-allowed (src/lib/theme-prepaint.ts, test guards drift). Why: reviewers read one accurate list and un-nonced inline scripts break silently.
- Each schema change is applied once as a single complete migration call; never call the migration tool with empty or placeholder SQL, and never create placeholder files. Why: empty migrations (0035, 0038) broke numbering and left changes unapplied.
- supabase-source/migrations mirrors applied drizzle migrations with identical filenames, numbers and bytes from the 0000 baseline (legacy copies unused); never edit applied folders when aligning mirrors. Why: CI/staging must match live without renumbering applied history.
- BAA generation embeds bundled licensed Unicode fonts, preserves canonical punctuation and rejects unsupported glyphs; signature matching is shared and storage uses the signer-name spelling. Why: new PDFs and acceptance must preserve the approved text without rewriting stored evidence.
- BAA correspondence styles are scoped to the shared signing page; new PDF page furniture is added separately from canonical prose and never rewrites stored PDFs. Why: email-matched presentation must not change agreement evidence or other portal screens.
- Current BAA panels select the configured version, separate older acceptances as history, and download by explicit current agreement ID; practice status also reads the existing acceptance gate. Why: a historical signature cannot represent current consent or select the wrong evidence.
- Push/PR CI is network-disabled offline tests/types; DB/staging workflows are manual-only, retaining disposable assertions, pairing/inbox/cleanup and AI candidate thresholds. Why: no automatic secrets/DB access; offline passes are not integration acceptance (docs/CI_ACCEPTANCE.md).
- Subdirectories have their own AGENTS.md (e.g. src/backend/AGENTS.md); read it before changing files there.
- Enterprise group/partner access uses separate memberships and published-only aggregate RPCs; branding shares existing email/report renderers and external API PDFs accept only safe summary DTOs. Why: delegated summaries must never widen is_member/can_see_phi or alter engine math.
- Appeals, Recovery ledger and Data quality rules live in src/backend/AGENTS.md; read it before changing those features. Why: keeps this file within budget.
- Appeals save refusals expose only exact known P0001 messages and use a generic fallback otherwise. Why: explain validation failures without leaking patient data or database details.
- Practice appeal PDFs use a validated envelope outside saved template wording and exact-payer binding; contacts use editable location/account-phone suggestions, and payer addresses are browser-local by account and selected practice. Why: no schema changes, cross-practice reuse or invented contacts, and claim-number checks stay intact.
- Appeal PDF enclosure lines come only from explicit document statements in template prose, before claim substitution. Why: never invent attachments.
- Appeal identity overrides are validated per letter, download-only and never stored; closing and signature stay together. Why: prevent missing identity and isolated signatures.
- Underpayment presentation shares labels/note and projects recorded paid/allowed/expected/variance unchanged; appendix cents are display-only. Why: allowance variance must not imply a cash-paid calculation.
- Portable hosts/providers default to Lovable Cloud; env switches enable Paubox, direct Zoho OAuth (PHI/dollar-free), app-tracking off and DB cron config. Why: move off Cloud without changing defaults.
- `build` defaults to node-server outside Lovable; `start` runs `.output`. Why: Node hosts (PORTABILITY §6).
- Turnstile uses a shared bounded script loader; retries and external resets remount and ignore stale callbacks, and login clears consumed tokens even on response failure. Why: failed security checks must recover without bypassing server verification.
- Product flags are evaluated by feature_enabled with stable organization rollout; report history uses a separate audited PHI-authorized RPC and superseded marker, never changes publication predicates. Why: kill switches and previous versions must not grant new tenant access or reactivate withdrawn reports.
- Server/RPC errors retain allowlisted codes and stage in fn/stage via /api/public/rpc-error; direct AI execution/preflight reads active prompt models. Why: preserve diagnosis without PHI and keep execution aligned with promotion metadata.
- The in-org demo builder and its audit_inputs isolation views are removed; engines read plain tables and future demos use separate organizations (demo columns/table kept as deprecated). Why: nothing reads demo rows and the views only added query cost.
- Finish demo setup runs one atomic SQL transaction after fresh authenticator proof, rehearses via a rollback subtransaction before commit, and reuses review/payload/recovery functions without invoking outbound services. Why: the user's own admin session must authorize the reversible Test-only setup.
- Missing audit queue entries are recovered through enqueue_audit_run by both scheduler wake and admin retry, after 15 minutes and under a shared lock; demo queue chains stop after scoring for admin review. Why: waiting status alone cannot execute, and demo jobs must never auto-publish or trigger outbound services.
- Read docs/PROJECT_RECORD.md (project brain: decisions, house rules, open items) before every task. Why: Fiza's standing record.
- tests/sql/role_isolation_matrix.sql (CI) probes every table, bucket and listed RPC per role; extend it for new tables/RPCs. Why: leaks must fail before merge.
- Fresh DBs use bootstrap/, never edits to 0000–0191. Why: applied files stay byte-identical; no test data leaves Cloud.

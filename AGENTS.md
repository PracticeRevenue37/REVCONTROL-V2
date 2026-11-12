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

- Pages/components use src/lib/router-compat.tsx; src/routes only wrap them. Why: preserve the ported SPA API.
- Uploads use bounded ZIP checks and org-scoped content hashes; optional mapping does not block required-data readiness. Database deadlines fail overdue attempts through existing maintenance and forbid same-row retry/late completion. Why: prevent tenant bypass, false blocking and timeout overwrite without changing engines.
- Backend source (migrations, edge functions) lives in supabase-source/, not supabase/. Why: keeps it from being applied or deployed to Lovable Cloud; the real backend is the user's own Supabase project.
- The RCM & A/R Audit document is data-driven from a typed report payload and shared by web and print views. Why: the fictional example and future live reports must use the same presentation without duplicating text.
- The Audit Guide chat streams Claude through the Lovable AI gateway from src/routes/api/assistant.ts, verifying the user's own-backend session token; threads live in browser sessionStorage without screenshots and are cleared on sign-out; hourly usage counts are written server-side only. Why: keeps the AI key and usage data server-side and no chat content persists on shared computers.
- The shared visual palette is centralized in tailwind.config.js and loaded through src/styles.css; the standalone RCM report maps those roles through its own CSS variables. Why: the ported interface and printable document must share brand colors while preserving print layout.
- Appearance uses account cache/metadata and prepaint initialization; shared CSS scopes accents and keeps print light. Why: preferences must not alter PDFs or privileges.
- Shared CSS and contextual FlowContent style dashboard Button/LinkButton, including portals. Why: preserve handlers and public controls.
- Guided tours are defined in src/lib/tours.ts and run by src/components/tour/TourProvider.tsx (mounted in portal/admin layouts); steps target data-tour attributes, falling back to visible button/label text. Why: tour text stays editable in one file and missing targets skip safely.
- Published ReportPayload drives charts (charges/payments never stacked); DashboardWorkspace + screen-only workspace-theme.css give edge-to-edge styling and sticky nav; :has scopes root backgrounds. Why: truthful series, unchanged print.
- Homepage styling uses landing-scoped CSS roles; its hero preview takes figures from the fictional report payload via sample-hero-preview. Why: must not change other pages, and figures must match the sample.
- Audit Guide UI (AI Elements primitives, isolated launcher with robot asset) uses chat-scoped tokens; the AI endpoint stays unchanged. Why: presentation changes must not alter assistant or navigation behaviour.
- The removed admin funnel stays removed. Why: requested scope.
- Admin Control Center costs use completed measured run cohorts, configured prices and active coder time; narrative transport usage is reserved and recorded server-side without content; historical usage stays unknown. Preserve isolated CSS, admin/MFA gates and fresh-code actions. Why: no invented costs or widened access.
- Practice-to-staff help requests live in support_tickets/support_messages with RLS (practice users see own org; admin/sales see all) and a shared SupportDesk component. Why: one help desk for both portals, no AI chat content stored.
- Email delivery uses email-delivery.server.ts with provider switching, Gmail UTF-8 MIME and fixed error codes; every app email renders from the shared layout in src/lib/email-templates.ts (HTML + plain text, also used by the admin preview); the BAA-signed email attaches the signed PDF by explicit client request, while the body carries no signer details. Why: one consistent design and no PHI or dollar amounts in email bodies.
- BAA email/download share baa-pdf.server.ts to verify the exact stored agreement PDF against its recorded hash; email never renders or backfills evidence. Why: failed attachment verification must block delivery, not silently omit proof.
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
- CI uses disposable local DB assertions/negative controls; staging requires env.is_staging, pairing, inbox and scoped cleanup; AI requires a matching PR candidate and exact thresholds. Why: skipped/stale checks must not imply acceptance (docs/CI_ACCEPTANCE.md).
- Subdirectories have their own AGENTS.md (e.g. src/backend/AGENTS.md); read it before changing files there.
- Enterprise group/partner access uses separate memberships and published-only aggregate RPCs; branding shares existing email/report renderers and external API PDFs accept only safe summary DTOs. Why: delegated summaries must never widen is_member/can_see_phi or alter engine math.
- Appeals, Recovery ledger and Data quality rules live in src/backend/AGENTS.md; read it before changing those features. Why: keeps this file within budget.
- Appeals save refusals expose only exact known P0001 messages and use a generic fallback otherwise. Why: explain validation failures without leaking patient data or database details.
- Zoho CRM is reached only through the linked connector gateway (src/backend/fns/_shared/zoho.server.ts); a missing link switches CRM features off and health reports crm not_configured. Lead data carries business contact/status only, never patient data, claims or dollar amounts. Why: no Zoho keys in the app and the company CRM stays PHI-free.
- Turnstile uses a shared bounded script loader; retries and external resets remount and ignore stale callbacks, and login clears consumed tokens even on response failure. Why: failed security checks must recover without bypassing server verification.
- Product flags are evaluated by feature_enabled with stable organization rollout; report history uses a separate audited PHI-authorized RPC and superseded marker, never changes publication predicates. Why: kill switches and previous versions must not grant new tenant access or reactivate withdrawn reports.
- Server/RPC errors retain allowlisted codes and stage in fn/stage via /api/public/rpc-error; direct AI execution/preflight reads active prompt models. Why: preserve diagnosis without PHI and keep execution aligned with promotion metadata.
- The in-org demo builder and its audit_inputs isolation views are removed; engines read plain tables and future demos use separate organizations (demo columns/table kept as deprecated). Why: nothing reads demo rows and the views only added query cost.
- Finish demo setup runs one atomic SQL transaction after fresh authenticator proof, rehearses via a rollback subtransaction before commit, and reuses review/payload/recovery functions without invoking outbound services. Why: the user's own admin session must authorize the reversible Test-only setup.
- Missing audit queue entries are recovered through enqueue_audit_run by both scheduler wake and admin retry, after 15 minutes and under a shared lock; demo queue chains stop after scoring for admin review. Why: waiting status alone cannot execute, and demo jobs must never auto-publish or trigger outbound services.
- Read docs/PROJECT_RECORD.md (project brain: decisions, house rules, open items) before every task. Why: Fiza's standing record.
- tests/sql/role_isolation_matrix.sql (CI) probes every table, bucket and listed RPC per role; extend it for new tables/RPCs. Why: leaks must fail before merge.

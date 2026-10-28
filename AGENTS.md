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
- Backend source (migrations, edge functions) lives in supabase-source/, not supabase/. Why: keeps it from being applied or deployed to Lovable Cloud; the real backend is the user's own Supabase project.
- The RCM & A/R Audit document is data-driven from a typed report payload and shared by web and print views. Why: the fictional example and future live reports must use the same presentation without duplicating text.
- The Audit Guide chat streams Claude through the Lovable AI gateway from src/routes/api/assistant.ts, verifying the user's own-backend session token; threads live in browser sessionStorage without screenshots and are cleared on sign-out; hourly usage counts are written server-side only. Why: keeps the AI key and usage data server-side and no chat content persists on shared computers.
- The shared visual palette is centralized in tailwind.config.js and loaded through src/styles.css; the standalone RCM report maps those roles through its own CSS variables. Why: the ported interface and printable document must share brand colors while preserving print layout.
- Appearance uses account cache/metadata and prepaint initialization; shared CSS scopes accents and keeps print light. Why: preferences must not alter PDFs or privileges.
- Shared CSS and contextual FlowContent style dashboard Button/LinkButton, including portals. Why: preserve handlers and public controls.
- Guided tours are defined in src/lib/tours.ts and run by src/components/tour/TourProvider.tsx (mounted in portal/admin layouts); steps target data-tour attributes, falling back to visible button/label text. Why: tour text stays editable in one file and missing targets skip safely.
- Published ReportPayload drives charts (charges/payments never stacked); DashboardWorkspace and screen-only workspace-theme.css share edge-to-edge styling and sticky navigation; :has scopes root backgrounds. Why: preserve truthful series, services, guards, calculations, public pages and print.
- Homepage styling uses landing-scoped CSS roles; its hero preview takes figures from the fictional report payload via sample-hero-preview. Why: must not change other pages, and figures must match the sample.
- Audit Guide UI (AI Elements primitives, isolated launcher with robot asset) uses chat-scoped tokens; the AI endpoint stays unchanged. Why: presentation changes must not alter assistant or navigation behaviour.
- The removed admin funnel stays removed. Why: preserve the requested dashboard scope.
- Admin Control Center uses isolated semantic CSS, an admin/MFA-gated server aggregate endpoint, and existing services behind fresh server-verified authenticator challenges; missing telemetry stays unavailable. Why: operational presentation must not alter practice access, audit calculations or invent monitoring data.
- Practice-to-staff help requests live in support_tickets/support_messages with RLS (practice users see own org; admin/sales see all) and a shared SupportDesk component. Why: one help desk for both portals, no AI chat content stored.
- Email delivery uses email-delivery.server.ts with provider switching and fixed error codes; every app email renders from the shared layout in src/lib/email-templates.ts (HTML + plain text, also used by the admin preview); the BAA-signed email attaches the signed PDF by explicit client request, while the body carries no signer details. Why: one consistent design and no PHI or dollar amounts in email bodies.
- Authentication security uses server-verified session IDs, persistent atomic rate buckets, session-scoped step-up proofs, restrictive database session policies and shared sensitive-operation guards; practice MFA retains its separate preference. Why: client UI checks alone cannot enforce security and refreshed tokens must not extend session lifetime.
- File security is enforced at server ingestion and storage policy boundaries; retained reports use numeric-only aggregates, hash-chain verification runs server-side, and outbound disclosure failures log only fixed codes. Why: browser validation and presentation masking cannot protect PHI.
- Integration/Playwright/axe tests use guarded TEST_* targets, synthetic fixtures and user sessions; omit secrets and raw DOM from reports. Why: never test production or conceal permission failures.
- Advanced settings reuse existing services and explicitly mark unavailable controls. Why: never imply an unpersisted security or delivery change.
- Two-step sign-in rules (staff always, practice opt-in, 10-minute pending QR reuse) live in src/lib/mfa-policy.ts and are shared by login, guards, /mfa and settings cards. Why: one tested rule set for every sign-in path.
- Two-step sign-in server actions (pending QR store, recovery codes, turn-off, admin reset) live in src/backend/fns/mfa.server.ts behind /api/public/mfa; pending setups are encrypted server-side, never in browser storage. Why: secrets must not sit in the browser and resets must be enforced server-side.

- Brand images share one CDN logo pointer and favicon uses its downscaled symbol; decorative hero artwork is separate. Why: keep branding consistent without replacing non-brand artwork.
- Registered data services pass the shared verified-session guard before their modules load, then retain handler-level role and tenant checks; only explicit server-worker services accept the service credential. Why: anonymous requests must fail before private work starts.
- No MCP server is shipped (/mcp removed); re-adding one requires supported OAuth plus role/tenant authorization for any data-backed tool. Why: it served no feature and carried unpatched dependency alerts.
- Dependency security overrides must stay within consumer ranges; SheetJS comes from its official CDN tarball pinned to an exact version, and PDF/spreadsheet reader upgrades need before/after output comparison. Why: a scanner-clean lockfile must not break parsing or transport behavior.
- The soft-launch upload switch (engine_settings 'uploads.accept_real', read via uploads_open()) is enforced in register_file and the uploads storage policy, not only the UI. Why: blocking uploads must hold even for direct API calls.
- Environment-specific values come from configuration (VITE_* in .env.<mode>, server secrets); APP_ENV unset means production, and non-production shows a banner, drops ad tags, allowlists email and skips CRM; staging-data seed/reset refuse in production. Why: staging must never reach real customers and production must stay unchanged (docs/ENVIRONMENTS.md).
- Tier 1 audits run through the pgmq queue audit_jobs: enqueue_audit_run/audit_claim_jobs/audit_job_finish own retries, finalize-once and step chaining; src/backend/fns/audit-worker.server.ts only executes jobs and calls the unchanged run_engine SQL. Why: large or concurrent audits must never run inside one request.
- Observability (error tracking, request/job JSON logs, security events, health, admin alerts) lives in src/backend/fns/_shared/{observability,alerts,health}.server.ts with scrubbing in src/lib/observability/scrub.ts; browser errors relay through /api/public/client-error so the Sentry DSN stays server-only. Why: one PHI-scrubbing path for every event and no secrets in the browser.
- PHI encryption goes through src/backend/fns/_shared/phi-keys.server.ts and every row with *_enc columns stores phi_key_id; rotation uses PHI_KEY/PHI_KEY_ID/PHI_KEYS_PREVIOUS plus the admin phi-rekey service. Why: keys must rotate without losing old data or logging plaintext.
- Security headers are defined once in src/lib/security-headers.ts and the control inventory lives in docs/SECURITY.md; update both when a control changes. Why: pen-test and BAA reviews read one accurate list.
- Data quality is computed only in SQL (data_quality_issues/data_quality_report, snapshot on audit_runs.data_quality); start-audit blocks only on its blocking reasons, and provider NPI rules are enforced by the validate_provider trigger with src/lib/data-quality.ts mirroring them for the UI. Why: checks must hold for direct API writes and never alter engine dollar logic.
- CI on pull requests lives in .github/workflows/ci.yml; database checks run only against a disposable local stack (tools/ci_db_tests.sh) and staging tools refuse unless env.is_staging is set. Why: security and audit-math regressions must fail before merge without touching production.

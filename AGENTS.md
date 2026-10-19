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

- Pages in src/pages and components keep their original react-router-dom-style API via src/lib/router-compat.tsx; src/routes files only wrap them. Why: the app was ported from a plain Vite SPA with minimal changes to its files.
- Backend source (migrations, edge functions) lives in supabase-source/, not supabase/. Why: keeps it from being applied or deployed to Lovable Cloud; the real backend is the user's own Supabase project.
- The RCM & A/R Audit document is data-driven from a typed report payload and shared by web and print views. Why: the fictional example and future live reports must use the same presentation without duplicating text.
- The Audit Guide chat streams Claude through the Lovable AI gateway from src/routes/api/assistant.ts, verifying the user's own-backend session token; threads live in browser sessionStorage without screenshots and are cleared on sign-out; hourly usage counts are written server-side only. Why: keeps the AI key and usage data server-side and no chat content persists on shared computers.
- The shared visual palette is centralized in tailwind.config.js and loaded through src/styles.css; the standalone RCM report maps those roles through its own CSS variables. Why: the ported interface and printable document must share brand colors while preserving print layout.
- Appearance uses account cache/metadata and prepaint initialization; shared CSS scopes accents and keeps print light. Why: preferences must not alter PDFs or privileges.
- Shared interaction states live in src/styles.css. Why: keep interaction behavior consistent across areas.
- Guided tours are defined in src/lib/tours.ts and run by src/components/tour/TourProvider.tsx (mounted in portal/admin layouts); steps target data-tour attributes, falling back to visible button/label text. Why: tour text stays editable in one file and missing targets skip safely.
- Practice dashboard charts come from the published ReportPayload via browser-safe AuditOverview; theme overrides live in a screen-only stylesheet scoped to the dashboard shell. Why: visuals must not alter audit calculations, admin, other portal pages or printed reports.
- Homepage styling uses landing-scoped CSS roles; its hero preview takes figures from the fictional report payload via sample-hero-preview. Why: must not change other pages, and figures must match the sample.
- Audit Guide UI (AI Elements primitives, isolated launcher with robot asset) uses chat-scoped tokens; the AI endpoint stays unchanged. Why: presentation changes must not alter assistant or navigation behaviour.
- The removed admin funnel stays removed. Why: preserve the requested dashboard scope.
- Admin Control Center uses isolated semantic CSS, an admin/MFA-gated server aggregate endpoint, and existing services behind fresh server-verified authenticator challenges; missing telemetry stays unavailable. Why: operational presentation must not alter practice access, audit calculations or invent monitoring data.
- Practice-to-staff help requests live in support_tickets/support_messages with RLS (practice users see own org; admin/sales see all) and a shared SupportDesk component. Why: one help desk for both portals, no AI chat content stored.
- Email delivery uses email-delivery.server.ts with provider switching and fixed error codes; BAA PDFs use authenticated org-scoped baa-download.server.ts with private storage and logged links. Why: keep signed documents out of email.
- Authentication security uses server-verified session IDs, persistent atomic rate buckets, session-scoped step-up proofs, restrictive database session policies and shared sensitive-operation guards; practice MFA retains its separate preference. Why: client UI checks alone cannot enforce security and refreshed tokens must not extend session lifetime.
- File security is enforced at server ingestion and storage policy boundaries; retained reports use numeric-only aggregates, hash-chain verification runs server-side, and outbound disclosure failures log only fixed codes. Why: browser validation and presentation masking cannot protect PHI.
- Integration/Playwright/axe tests use guarded TEST_* targets, synthetic fixtures and user sessions; omit secrets and raw DOM from reports. Why: never test production or conceal permission failures.
- Advanced settings reuse existing services and explicitly mark unavailable controls. Why: never imply an unpersisted security or delivery change.
- Two-step sign-in rules (staff always, practice opt-in, 10-minute pending QR reuse) live in src/lib/mfa-policy.ts and are shared by login, guards, /mfa and settings cards. Why: one tested rule set for every sign-in path.
- Two-step sign-in server actions (pending QR store, recovery codes, turn-off, admin reset) live in src/backend/fns/mfa.server.ts behind /api/public/mfa; pending setups are encrypted server-side, never in browser storage. Why: secrets must not sit in the browser and resets must be enforced server-side.

- All visual brand placements use the shared CDN logo pointer, with a locally downscaled symbol for the favicon. Why: one supplied logo stays consistent across public, auth, portal, admin and printable reports.

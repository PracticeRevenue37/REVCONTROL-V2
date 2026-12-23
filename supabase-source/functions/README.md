# supabase-source/functions: NOT DEPLOYED

These functions are reference copies only. They are not deployed to the Supabase project
`nqybanhbkwngworihnfb`, which has no Edge Functions, and nothing in this repository deploys them.

Production runs the app's own server modules in `src/backend/fns/` (registered in
`src/backend/fns/registry.server.ts`). The app serves any request to a URL containing `/functions/v1/` in-process
through `localFetch` (`src/backend/fns/_shared/runtime.server.ts`), so `audit-action`, `run-audit`, `crm-sync`
and `send-email` run from `src/`, not from these copies.

Do not deploy from here, and do not treat these copies as the live behavior. They can drift from `src/`.
For example, the denial input in `run-audit/index.ts` reads `data_reviewed` and `overview_v1`, which are not present
when the narrative is written (see `denialInput` in `src/backend/fns/run-audit.server.ts`). Change behavior in `src/`.
The tests in this folder (`index_test.ts`) run only under Deno and are kept for reference.

// Fails when the client build output mentions a server-only secret name.
// Usage: node tools/check-client-bundle.mjs [dir=.output/public]. Prints file names and variable names only.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const SERVER_SECRET_NAMES = [
  "SUPABASE_SERVICE_ROLE_KEY", "ANTHROPIC_API_KEY", "PHI_KEY", "PHI_KEYS_PREVIOUS", "SAM_API_KEY", "SENTRY_DSN",
  "TURNSTILE_SECRET_KEY", "PAUBOX_API_KEY", "ZEPTOMAIL_API_KEY", "MS_CLIENT_SECRET", "GOOGLE_MAIL_API_KEY",
  "LOVABLE_API_KEY", "ZOHO_CLIENT_SECRET", "ZOHO_REFRESH_TOKEN", "ZOHO_CRM_API_KEY", "BOOKING_WEBHOOK_SECRET",
  "SLACK_WEBHOOK_URL", "STAGING_TEST_PASSWORD", "OPENAI_API_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET",
];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(js|mjs|css|html|json|map|txt)$/.test(name)) yield p;
  }
}

export function scanForSecretNames(dir, names = SERVER_SECRET_NAMES) {
  const hits = [];
  for (const file of walk(dir)) {
    const text = readFileSync(file, "utf8");
    for (const n of names) if (text.includes(n)) hits.push({ file, name: n });
  }
  return hits;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] ?? ".output/public";
  const hits = scanForSecretNames(dir);
  if (hits.length) {
    for (const h of hits) console.error(`server secret name in client bundle: ${h.name} (${h.file})`);
    process.exit(1);
  }
  console.log(`client bundle clean: ${dir} mentions none of ${SERVER_SECRET_NAMES.length} server secret names`);
}

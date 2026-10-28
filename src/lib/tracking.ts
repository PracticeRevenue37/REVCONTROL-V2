import { GTM_ID } from "./constants";
import { IS_PRODUCTION } from "./app-env";

// PRD 13.6: ad tags load ONLY on public marketing pages and only after cookie consent.
// UTM parameters and click IDs are captured on landing and sent with the signup.
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid", "msclkid"];
const PUBLIC_TAG_PATHS = ["/", "/free-audit", "/sample-report", "/security"];

export function captureUtm(search: string) {
  const q = new URLSearchParams(search);
  const found = Object.fromEntries(UTM_KEYS.filter((k) => q.get(k)).map((k) => [k, q.get(k)!]));
  if (Object.keys(found).length) {
    try { localStorage.setItem("utm", JSON.stringify({ ...found, landing_page: location.pathname, captured_at: new Date().toISOString() })); } catch { /* private mode */ }
  }
}
export function storedUtm(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem("utm") ?? "{}"); } catch { return {}; }
}

export const consentGiven = () => { try { return localStorage.getItem("cookie_consent") === "yes"; } catch { return false; } };
export function setConsent(yes: boolean) { try { localStorage.setItem("cookie_consent", yes ? "yes" : "no"); } catch { /* ignore */ } }

let loaded = false;
export function loadMarketingTags(pathname: string) {
  if (loaded || !IS_PRODUCTION || !GTM_ID || !consentGiven() || !PUBLIC_TAG_PATHS.includes(pathname)) return;
  loaded = true;
  const w = window as unknown as { dataLayer: unknown[] };
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`;
  document.head.appendChild(s);
}

/** Tags must never run inside the portal or admin: reload the page without them if they were loaded. */
export function dropTagsForPrivateArea() {
  if ((window as unknown as { dataLayer?: unknown }).dataLayer || loaded) window.location.reload();
}

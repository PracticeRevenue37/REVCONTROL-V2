import { GTM_ID } from "./constants";
import { IS_PRODUCTION } from "./app-env";

// PRD 13.6: ad tags load ONLY on public marketing pages and only after cookie consent.
// UTM parameters and click IDs are captured on landing and sent with the signup.
const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "gclid",
  "fbclid",
  "msclkid",
];
export const PUBLIC_TAG_PATHS = ["/", "/free-audit", "/sample-report", "/security"];
const PRIVATE_APP_PREFIXES = [
  "/app",
  "/admin",
  "/portal",
  "/mfa",
  "/mfa-challenge",
  "/login",
  "/signup",
  "/reset",
  "/reset-password",
  "/accept-invite",
];

/** True for logged-in portal/admin areas and auth screens. */
export function isPrivateAppPath(pathOrUrl: string | undefined): boolean {
  if (!pathOrUrl) return false;
  let pathname = pathOrUrl;
  try {
    if (/^https?:\/\//i.test(pathOrUrl)) pathname = new URL(pathOrUrl).pathname;
  } catch {
    /* treat as raw path */
  }
  const clean = pathname.split("?")[0]?.split("#")[0] ?? "";
  return PRIVATE_APP_PREFIXES.some((p) => clean === p || clean.startsWith(`${p}/`));
}

/** Browser switch: VITE_APP_TRACKING_ON_APP=false disables browser monitoring on logged-in/auth pages. */
export function appTrackingEnabledBrowser(
  flag = (import.meta.env as Record<string, string | undefined>)["VITE_APP_TRACKING_ON_APP"],
): boolean {
  return (flag ?? "").trim().toLowerCase() !== "false";
}

/** True when a browser session exists (any signed-in user). Tags never load for signed-in visitors. */
export function hasSignedInSession(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? "";
      if (k.startsWith("sb-") && k.endsWith("-auth-token") && localStorage.getItem(k)) return true;
    }
  } catch {
    /* storage blocked: treat as signed out */
  }
  return false;
}

/** Tags may load only on the listed public pages, for signed-out visitors, in production, after consent. */
export function tagsAllowed(
  pathname: string,
  signedIn: boolean,
  consent: boolean,
  production: boolean,
  gtmId: string,
): boolean {
  return production && !!gtmId && consent && !signedIn && PUBLIC_TAG_PATHS.includes(pathname);
}

export function captureUtm(search: string) {
  const q = new URLSearchParams(search);
  const found = Object.fromEntries(UTM_KEYS.filter((k) => q.get(k)).map((k) => [k, q.get(k)!]));
  if (Object.keys(found).length) {
    try {
      localStorage.setItem(
        "utm",
        JSON.stringify({
          ...found,
          landing_page: location.pathname,
          captured_at: new Date().toISOString(),
        }),
      );
    } catch {
      /* private mode */
    }
  }
}
export function storedUtm(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem("utm") ?? "{}");
  } catch {
    return {};
  }
}

export const consentGiven = () => {
  try {
    return localStorage.getItem("cookie_consent") === "yes";
  } catch {
    return false;
  }
};
export function setConsent(yes: boolean) {
  try {
    localStorage.setItem("cookie_consent", yes ? "yes" : "no");
  } catch {
    /* ignore */
  }
}

let loaded = false;
export function loadMarketingTags(pathname: string) {
  if (loaded || !tagsAllowed(pathname, hasSignedInSession(), consentGiven(), IS_PRODUCTION, GTM_ID))
    return;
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
export function tagsLoaded() {
  return loaded || !!(window as unknown as { dataLayer?: unknown }).dataLayer;
}

/** Site-wide guard: on any page where tags are not allowed (signed in, or not a listed public page), reload without them. */
export function enforceTagScope(pathname: string) {
  if (!tagsLoaded()) return;
  if (!tagsAllowed(pathname, hasSignedInSession(), consentGiven(), IS_PRODUCTION, GTM_ID))
    window.location.reload();
}

export function dropTagsForPrivateArea() {
  if ((window as unknown as { dataLayer?: unknown }).dataLayer || loaded) window.location.reload();
}

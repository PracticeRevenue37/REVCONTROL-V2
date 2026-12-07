// Browser error tracking: uncaught errors and rejections are scrubbed here, then sent to
// our own server, which scrubs again and forwards to Sentry (the DSN never reaches the browser).
import { scrubText, scrubUrl } from "./scrub";
import { appTrackingEnabledBrowser, isPrivateAppPath } from "@/lib/tracking";

let installed = false,
  sent = 0;

/** Returns false when VITE_APP_TRACKING_ON_APP=false and the page is a logged-in/auth route. */
export function browserErrorReportingAllowed(
  pathname: string,
  appTrackingFlag?: string,
): boolean {
  if (!appTrackingEnabledBrowser(appTrackingFlag) && isPrivateAppPath(pathname)) return false;
  return true;
}

export function reportBrowserError(e: unknown) {
  if (typeof window === "undefined" || sent >= 10) return; // cap per page load
  if (!browserErrorReportingAllowed(window.location.pathname)) return;
  sent++;
  const err = e instanceof Error ? e : new Error(typeof e === "string" ? e : "Unhandled rejection");
  const body = JSON.stringify({
    message: scrubText(err.message),
    type: scrubText(err.name, 80),
    stack: err.stack ? scrubText(err.stack, 6000) : undefined,
    url: scrubUrl(window.location.href),
  });
  fetch("/api/public/client-error", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => null);
}

export function installBrowserErrorTracking() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (ev) => reportBrowserError(ev.error ?? ev.message));
  window.addEventListener("unhandledrejection", (ev) => reportBrowserError(ev.reason));
}

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { loadTurnstile } from "@/lib/turnstile-loader";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, o: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id: string) => void;
    };
  }
}

let cached: Promise<string> | null = null;
function fetchSiteKey(): Promise<string> {
  cached ??= fetch("/api/public/turnstile-config")
    .then((r) => r.json() as Promise<{ siteKey?: string }>)
    .then((d) => d.siteKey || "")
    .catch(() => {
      cached = null;
      return "";
    });
  return cached;
}
/** Public site key from the server; "" while loading or when Turnstile is off. */
export function useTurnstileSiteKey(): string {
  const [k, setK] = useState("");
  useEffect(() => {
    let on = true;
    fetchSiteKey().then((v) => {
      if (on) setK(v);
    });
    return () => {
      on = false;
    };
  }, []);
  return k;
}

/** Reports a Turnstile failure code only (no email, no IP) so admins can see how often checks fail. */
function reportFailure(code: string, flow?: string) {
  const c =
    String(code || "unknown")
      .toLowerCase()
      .replace(/[^0-9a-z]/g, "")
      .slice(0, 12) || "unknown";
  void fetch("/api/public/turnstile-config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: c, host: location.hostname.toLowerCase(), flow }),
    keepalive: true,
  }).catch(() => {});
}

export const TURNSTILE_FAILED_TEXT =
  "Security check didn't complete. Refresh the page, turn off VPN or ad-blockers, or try another browser.";

/** Cloudflare Turnstile widget. Renders nothing when no site key is configured. Retries once on failure, then offers Try again. */
export function Turnstile({
  onToken,
  resetKey,
  fallbackHref,
  flow,
}: {
  onToken: (t: string | null) => void;
  resetKey?: number;
  fallbackHref?: string;
  /** Fixed page name sent with failure reports. */
  flow?: "signup" | "login" | "reset" | "invite";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const retried = useRef(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const TURNSTILE_SITE_KEY = useTurnstileSiteKey();
  useEffect(() => {
    onToken(null);
    retried.current = false;
    setFailed(false);
  }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !ref.current || failed) return;
    let gone = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const fail = (code: string) => {
      if (gone) return;
      onToken(null);
      reportFailure(code, flow);
      if (!retried.current) {
        retried.current = true;
        retryTimer = setTimeout(() => {
          if (!gone) setAttempt((n) => n + 1);
        }, 1000);
        return;
      }
      setFailed(true);
    };
    loadTurnstile()
      .then(() => {
        if (gone || !ref.current || !window.turnstile) return;
        id.current = window.turnstile.render(ref.current, {
          sitekey: TURNSTILE_SITE_KEY,
          size: "flexible",
          retry: "auto",
          callback: (t: string) => {
            if (!gone) {
              clearTimeout(retryTimer);
              retried.current = false;
              onToken(t);
            }
          },
          "expired-callback": () => {
            if (!gone) {
              onToken(null);
              setAttempt((n) => n + 1);
            }
          },
          "timeout-callback": () => fail("timeout"),
          "error-callback": (code: string) => {
            fail(code);
            return true;
          },
        });
      })
      .catch(() => fail("load"));
    return () => {
      gone = true;
      clearTimeout(retryTimer);
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [TURNSTILE_SITE_KEY, failed, attempt, resetKey]);
  if (!TURNSTILE_SITE_KEY) return null;
  if (failed)
    return (
      <div role="alert" className="rounded-md border px-4 py-3 text-sm ui-warning">
        <p>{TURNSTILE_FAILED_TEXT}</p>
        <Button
          type="button"
          variant="ghost"
          className="mt-2 font-semibold underline"
          onClick={() => {
            retried.current = false;
            onToken(null);
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </Button>
        {fallbackHref && (
          <a
            href={fallbackHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 block underline"
          >
            Open login in a new tab
          </a>
        )}
      </div>
    );
  return <div ref={ref} className="min-h-[65px] w-full" />;
}

import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void; remove: (id: string) => void };
  }
}

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let cached: Promise<string> | null = null;
function fetchSiteKey(): Promise<string> {
  cached ??= fetch("/api/public/turnstile-config").then((r) => r.json() as Promise<{ siteKey?: string }>).then((d) => d.siteKey || "").catch(() => { cached = null; return ""; });
  return cached;
}
/** Public site key from the server; "" while loading or when Turnstile is off. */
export function useTurnstileSiteKey(): string {
  const [k, setK] = useState("");
  useEffect(() => { let on = true; fetchSiteKey().then((v) => { if (on) setK(v); }); return () => { on = false; }; }, []);
  return k;
}

function load(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  return new Promise((res, rej) => {
    let s = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
    if (!s) { s = document.createElement("script"); s.src = SRC; s.async = true; document.head.appendChild(s); }
    s.addEventListener("load", () => res());
    s.addEventListener("error", () => rej(new Error("turnstile")));
  });
}

/** Reports a Turnstile failure code only (no email, no IP) so admins can see how often checks fail. */
function reportFailure(code: string) {
  const c = String(code || "unknown").toLowerCase().replace(/[^0-9a-z]/g, "").slice(0, 12) || "unknown";
  void fetch("/api/public/turnstile-config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: c }), keepalive: true }).catch(() => {});
}

export const TURNSTILE_FAILED_TEXT = "Security check didn't complete. Refresh the page, turn off VPN or ad-blockers, or try another browser.";

/** Cloudflare Turnstile widget. Renders nothing when no site key is configured. Retries once on failure, then offers Try again. */
export function Turnstile({ onToken, resetKey }: { onToken: (t: string | null) => void; resetKey?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const retried = useRef(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const TURNSTILE_SITE_KEY = useTurnstileSiteKey();
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !ref.current || failed) return;
    let gone = false;
    const fail = (code: string) => {
      onToken(null); reportFailure(code);
      if (!retried.current && id.current && window.turnstile) { retried.current = true; window.turnstile.reset(id.current); return; }
      setFailed(true);
    };
    load().then(() => {
      if (gone || !ref.current || !window.turnstile) return;
      id.current = window.turnstile.render(ref.current, {
        sitekey: TURNSTILE_SITE_KEY, size: "flexible", retry: "never",
        callback: (t: string) => { retried.current = false; onToken(t); },
        "expired-callback": () => onToken(null),
        "timeout-callback": () => fail("timeout"),
        "error-callback": (code: string) => { fail(code); return true; },
      });
    }).catch(() => fail("load"));
    return () => { gone = true; if (id.current && window.turnstile) window.turnstile.remove(id.current); id.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [TURNSTILE_SITE_KEY, failed, attempt]);
  useEffect(() => { if (resetKey && id.current && window.turnstile) { window.turnstile.reset(id.current); onToken(null); } }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!TURNSTILE_SITE_KEY) return null;
  if (failed) return (
    <div role="alert" className="rounded-xl border border-border bg-muted p-3 text-sm text-foreground">
      <p>{TURNSTILE_FAILED_TEXT}</p>
      <button type="button" className="mt-2 font-semibold underline" onClick={() => { retried.current = false; setFailed(false); setAttempt((n) => n + 1); }}>Try again</button>
    </div>
  );
  return <div ref={ref} className="min-h-[65px] w-full" />;
}

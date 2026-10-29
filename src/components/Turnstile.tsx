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

/** Cloudflare Turnstile widget. Renders nothing when no site key is configured. */
export function Turnstile({ onToken, resetKey }: { onToken: (t: string | null) => void; resetKey?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const TURNSTILE_SITE_KEY = useTurnstileSiteKey();
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !ref.current) return;
    let gone = false;
    load().then(() => {
      if (gone || !ref.current || !window.turnstile) return;
      id.current = window.turnstile.render(ref.current, {
        sitekey: TURNSTILE_SITE_KEY, size: "flexible",
        callback: (t: string) => onToken(t), "expired-callback": () => onToken(null), "error-callback": () => onToken(null),
      });
    }).catch(() => onToken(null));
    return () => { gone = true; if (id.current && window.turnstile) window.turnstile.remove(id.current); id.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [TURNSTILE_SITE_KEY]);
  useEffect(() => { if (resetKey && id.current && window.turnstile) { window.turnstile.reset(id.current); onToken(null); } }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!TURNSTILE_SITE_KEY) return null;
  return <div ref={ref} className="min-h-[65px] w-full" />;
}

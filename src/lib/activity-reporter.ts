// Reports genuine user input to the server idle check (security_note_activity).
// Only trusted click/tap/key/typing/back-forward; never timers, polling, mouse movement,
// scrolling, tab switching or token refresh. Shared 60 s throttle across tabs via localStorage.
export const ACTIVITY_EVENTS = ["click", "touchstart", "keydown", "input", "popstate"] as const;
export const ACTIVITY_KEY = "revlens_activity_sent_at";
export const ACTIVITY_INTERVAL_MS = 60_000;
export const SIGN_IN_AGAIN = "Please sign in again.";

type Rpc = () => PromiseLike<{ error: { message?: string } | null }>;

export function startActivityReporter(opts: {
  rpc: Rpc;
  onSignInAgain: (message: string) => void;
  target?: Pick<Window, "addEventListener" | "removeEventListener">;
  storage?: Pick<Storage, "getItem" | "setItem">;
  now?: () => number;
}): () => void {
  const target = opts.target ?? window;
  const storage = opts.storage ?? window.localStorage;
  const now = opts.now ?? Date.now;
  const onEvent = (e: Event) => {
    if (!e.isTrusted) return;
    const t = now();
    let last = 0;
    try {
      last = Number(storage.getItem(ACTIVITY_KEY)) || 0;
      if (t - last < ACTIVITY_INTERVAL_MS) return;
      storage.setItem(ACTIVITY_KEY, String(t));
    } catch {
      /* storage blocked: server 60 s guard still applies */
    }
    Promise.resolve(opts.rpc()).then(
      ({ error }) => {
        // Only the exact refusal signs out; a missing function or any other error stays silent.
        if (error?.message === SIGN_IN_AGAIN) opts.onSignInAgain(SIGN_IN_AGAIN);
      },
      () => {},
    );
  };
  ACTIVITY_EVENTS.forEach((n) => target.addEventListener(n, onEvent, { passive: true, capture: true }));
  return () =>
    ACTIVITY_EVENTS.forEach((n) => target.removeEventListener(n, onEvent, { capture: true }));
}

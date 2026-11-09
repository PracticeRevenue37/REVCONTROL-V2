const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const LOAD_TIMEOUT_MS = 15000;
let pending: Promise<void> | null = null;

/** Share loading between forms, but discard failed scripts so recovery really reloads. */
export function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (pending) return pending;
  pending = new Promise<void>((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = SRC;
      script.async = true;
    }
    const element = script;
    const cleanup = () => {
      clearTimeout(timer);
      element.removeEventListener("load", loaded);
      element.removeEventListener("error", failed);
    };
    const failed = () => {
      cleanup();
      element.remove();
      reject(new Error("turnstile_load"));
    };
    const loaded = () => {
      if (!window.turnstile) {
        failed();
        return;
      }
      cleanup();
      resolve();
    };
    const timer = setTimeout(failed, LOAD_TIMEOUT_MS);
    element.addEventListener("load", loaded);
    element.addEventListener("error", failed);
    if (!element.isConnected) document.head.appendChild(element);
  }).finally(() => {
    pending = null;
  });
  return pending;
}

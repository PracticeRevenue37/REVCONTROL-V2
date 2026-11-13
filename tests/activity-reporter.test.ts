import { describe, expect, it, vi } from "vitest";
import { ACTIVITY_KEY, startActivityReporter } from "@/lib/activity-reporter";

function setup(error: { message?: string } | null = null, rejects = false) {
  const handlers: Record<string, (e: Event) => void> = {};
  const store = new Map<string, string>();
  let t = 1_000_000;
  const rpc = vi.fn(() => (rejects ? Promise.reject(new Error("x")) : Promise.resolve({ error })));
  const onSignInAgain = vi.fn();
  startActivityReporter({
    rpc,
    onSignInAgain,
    target: { addEventListener: (n: string, h: never) => (handlers[n] = h), removeEventListener: () => {} } as never,
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
    now: () => t,
  });
  const fire = (name: string, isTrusted = true) => handlers[name]?.({ isTrusted } as Event);
  return { rpc, onSignInAgain, fire, store, advance: (ms: number) => (t += ms), handlers };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("activity reporter", () => {
  it("ignores untrusted events and never listens to mouse movement, scroll or tab switching", () => {
    const s = setup();
    s.fire("click", false);
    expect(s.rpc).not.toHaveBeenCalled();
    for (const n of ["mousemove", "scroll", "visibilitychange", "focus"]) expect(s.handlers[n]).toBeUndefined();
  });
  it("sends at most one call a minute, shared across tabs", () => {
    const s = setup();
    s.fire("keydown");
    s.advance(59_000);
    s.fire("click");
    expect(s.rpc).toHaveBeenCalledTimes(1);
    s.store.set(ACTIVITY_KEY, String(1_059_000)); // another tab just sent
    s.advance(30_000);
    s.fire("input");
    expect(s.rpc).toHaveBeenCalledTimes(1);
    s.advance(31_000);
    s.fire("touchstart");
    expect(s.rpc).toHaveBeenCalledTimes(2);
  });
  it("stays silent while the database function is missing or the call fails", async () => {
    for (const s of [setup({ message: "Could not find the function public.security_note_activity" }), setup(null, true)]) {
      s.fire("click");
      await flush();
      expect(s.onSignInAgain).not.toHaveBeenCalled();
    }
  });
  it("signs out with the exact message on 'Please sign in again.'", async () => {
    const s = setup({ message: "Please sign in again." });
    s.fire("popstate");
    await flush();
    expect(s.onSignInAgain).toHaveBeenCalledWith("Please sign in again.");
  });
});

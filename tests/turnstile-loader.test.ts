import { afterEach, describe, expect, it, vi } from "vitest";
import { loadTurnstile } from "@/lib/turnstile-loader";

function browserStub() {
  const elements: EventTarget[] = [];
  let current: (EventTarget & { isConnected: boolean; remove: () => void }) | null = null;
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", {
    querySelector: () => current,
    createElement: () => {
      const element = Object.assign(new EventTarget(), {
        isConnected: false,
        remove() {
          current = null;
          this.isConnected = false;
        },
      });
      elements.push(element);
      return element;
    },
    head: {
      appendChild: (element: typeof current) => {
        current = element;
        if (element) element.isConnected = true;
      },
    },
  });
  return elements;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Turnstile script recovery", () => {
  it("reloads a failed script on the next attempt", async () => {
    const elements = browserStub();
    const first = loadTurnstile();
    const failure = expect(first).rejects.toThrow("turnstile_load");
    elements[0].dispatchEvent(new Event("error"));
    await failure;
    const retry = loadTurnstile();
    expect(elements).toHaveLength(2);
    window.turnstile = { render: () => "widget", reset: () => {}, remove: () => {} };
    elements[1].dispatchEvent(new Event("load"));
    await retry;
  });
  it("shares a pending script load between forms", async () => {
    const elements = browserStub();
    const first = loadTurnstile();
    expect(loadTurnstile()).toBe(first);
    expect(elements).toHaveLength(1);
    window.turnstile = { render: () => "widget", reset: () => {}, remove: () => {} };
    elements[0].dispatchEvent(new Event("load"));
    await first;
  });
  it("times out stalled loading after 15 seconds and permits retry", async () => {
    vi.useFakeTimers();
    const elements = browserStub();
    const failure = expect(loadTurnstile()).rejects.toThrow("turnstile_load");
    await vi.advanceTimersByTimeAsync(15000);
    await failure;
    const retry = loadTurnstile();
    expect(elements).toHaveLength(2);
    window.turnstile = { render: () => "widget", reset: () => {}, remove: () => {} };
    elements[1].dispatchEvent(new Event("load"));
    await retry;
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The inbox module imports the browser client; the markup test never calls it.
vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/lib/api", () => ({ rpc: vi.fn(), invoke: vi.fn() }));

import { ADMIN_CANCEL_CONFIRM, adminCancelAllowed } from "../src/lib/booking/admin-cancel";
import { BookedCalls } from "../src/components/support/CallRequestsInbox";

const future = new Date(Date.now() + 2 * 86_400_000).toISOString();
const row = (over: Record<string, unknown> = {}) => ({
  id: "22222222-2222-4222-8222-222222222222",
  name: "Synthetic Contact",
  practice_name: "Synthetic Practice",
  email: "contact@example.test",
  phone: "6316523106",
  preferred_day: "2099-01-05",
  window_start: "14:00",
  window_end: "14:30",
  timezone: "America/New_York",
  topic: "review call",
  status: "Booked",
  slot_start: future,
  ...over,
});

describe("admin cancel rule", () => {
  const now = new Date("2027-01-05T15:00:00Z");
  it("allows only a Booked call whose 30-minute slot has not ended", () => {
    expect(adminCancelAllowed("Booked", "2027-01-05T19:30:00Z", now)).toBe(true);
    expect(adminCancelAllowed("Booked", "2027-01-05T14:45:00Z", now)).toBe(true); // still running: ends 15:15 UTC, after 15:00 UTC
  });
  it("refuses a call whose slot has ended, at the exact end instant, or with another status", () => {
    expect(adminCancelAllowed("Booked", "2027-01-05T14:00:00Z", new Date("2027-01-05T14:30:00Z"))).toBe(false);
    expect(adminCancelAllowed("Booked", "2027-01-05T14:00:00Z", new Date("2027-01-05T14:45:00Z"))).toBe(false);
    for (const status of ["Done", "NoShow", "Cancelled", "New"]) expect(adminCancelAllowed(status, "2027-01-05T19:30:00Z", now)).toBe(false);
    expect(adminCancelAllowed("Booked", null, now)).toBe(false);
  });
  it("keeps the confirmation text that says who is told", () => {
    expect(ADMIN_CANCEL_CONFIRM).toMatch(/practice and the team will be emailed/);
  });
});

describe("Cancel call button in Upcoming calls", () => {
  const noop = () => {};
  it("appears on an upcoming, cancellable booking next to Mark done and No-show", () => {
    const html = renderToStaticMarkup(createElement(BookedCalls, { rows: [row()], past: false, cancellable: true, onChanged: noop }));
    expect(html).toContain("Cancel call");
    expect(html).toContain("Mark done");
    expect(html).toContain("No-show");
  });
  it("is not offered for past calls awaiting an outcome", () => {
    const html = renderToStaticMarkup(createElement(BookedCalls, { rows: [row({ slot_start: "2020-01-05T14:00:00Z" })], past: true, onChanged: noop }));
    expect(html).not.toContain("Cancel call");
    expect(html).toContain("Mark done");
  });
  it("is not offered when the list is not marked cancellable", () => {
    const html = renderToStaticMarkup(createElement(BookedCalls, { rows: [row()], past: false, onChanged: noop }));
    expect(html).not.toContain("Cancel call");
  });
  it("is not offered for a call that is no longer Booked", () => {
    const html = renderToStaticMarkup(createElement(BookedCalls, { rows: [row({ status: "Done" })], past: false, cancellable: true, onChanged: noop }));
    expect(html).not.toContain("Cancel call");
  });
});

import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ step: vi.fn(), session: vi.fn(), fetch: vi.fn() }));
vi.mock("@/lib/security-client", () => ({ ensureStepUp: m.step }));
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { getSession: m.session } } }));
import { downloadServerReport } from "@/lib/report-pdf-download";
const ids = { report_id: "synthetic-report", run_id: "synthetic-run", version: 1 };
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", m.fetch);
  m.step.mockResolvedValue(undefined);
  m.session.mockResolvedValue({ data: { session: { access_token: "synthetic" } } });
});
it("uses the existing download only for explicit missing snapshot setup", async () => {
  m.fetch.mockResolvedValue(Response.json({ code: "PDF_SNAPSHOT_UNAVAILABLE" }, { status: 503 }));
  const fallback = vi.fn().mockResolvedValue(undefined);
  await downloadServerReport(ids, fallback);
  expect(fallback).toHaveBeenCalledTimes(1);
  expect(m.step).toHaveBeenCalledTimes(1);
});
for (const status of [401, 403, 409, 503]) {
  it(`does not bypass access/version/delivery refusal ${status}`, async () => {
    m.fetch.mockResolvedValue(Response.json({ error: "refused" }, { status }));
    const fallback = vi.fn();
    await expect(downloadServerReport(ids, fallback)).rejects.toThrow();
    expect(fallback).not.toHaveBeenCalled();
  });
}

import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ auth: vi.fn(), rpc: vi.fn(), render: vi.fn() }));
vi.mock("@/backend/fns/_shared/security.server", () => ({ authenticatedSecurity: m.auth }));
vi.mock("@/backend/fns/report-pdf-renderer.server", () => ({ renderReportPdf: m.render }));
import { getHandler } from "@/backend/fns/report-pdf.server";
const ids = {
  report_id: "00000000-0000-4000-8000-000000000001",
  run_id: "00000000-0000-4000-8000-000000000002",
  version: 7,
};
const req = (data: unknown = ids) =>
  new Request("https://example.test/api/public/fn/report-pdf", {
    method: "POST",
    body: JSON.stringify(data),
  });
beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ db: { rpc: m.rpc }, ctx: { org_id: "verified-org" } });
  m.rpc.mockImplementation(async (name: string) => ({
    data:
      name === "feature_enabled"
        ? true
        : name === "report_pdf_bundle"
          ? { report_id: ids.report_id, version: 7, report: { template: "rcm_ar_audit", practiceName: "Summit Dermatology Partners", reportDate: "2026-11-12" } }
          : null,
    error: null,
  }));
  m.render.mockResolvedValue(new TextEncoder().encode("%PDF-synthetic"));
});
it("requires a verified session", async () => {
  m.auth.mockResolvedValue(null);
  expect((await getHandler()(req())).status).toBe(401);
  expect(m.render).not.toHaveBeenCalled();
});
it("rejects browser figures", async () => {
  expect((await getHandler()(req({ ...ids, headline: 123 }))).status).toBe(400);
  expect(m.render).not.toHaveBeenCalled();
});
it("requires exactly the requested immutable version", async () => {
  m.rpc.mockImplementation(async (name: string) => ({
    data:
      name === "feature_enabled"
        ? true
        : name === "report_pdf_bundle"
          ? { report_id: ids.report_id, version: 8, report: { template: "rcm_ar_audit" } }
          : null,
  }));
  expect((await getHandler()(req())).status).toBe(409);
  expect(m.render).not.toHaveBeenCalled();
});
it("never falls back to current appendices when the bundle is missing", async () => {
  m.rpc.mockImplementation(async (name: string) => ({
    data: name === "feature_enabled" ? true : null,
    error: name === "report_pdf_bundle" ? { code: "PGRST202", message: "Could not find the function public.report_pdf_bundle(p_report, p_run, p_version) in the schema cache" } : null,
  }));
  const response = await getHandler()(req());
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ code: "PDF_SNAPSHOT_UNAVAILABLE" });
  expect(m.render).not.toHaveBeenCalled();
  expect(m.rpc.mock.calls.some(([name]) => name === "report_appeal_list")).toBe(false);
});
for (const [code, status] of [["42501", 403], ["57014", 503], ["42883", 503]] as const) {
  it(`never labels installed bundle failure ${code} as missing snapshot setup`, async () => {
    m.rpc.mockImplementation(async (name: string) => ({
      data: name === "feature_enabled" ? true : null,
      error: name === "report_pdf_bundle" ? { code, message: "synthetic refusal" } : null,
    }));
    const response = await getHandler()(req());
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ code: "PDF_BUNDLE_FAILED" });
    expect(m.render).not.toHaveBeenCalled();
  });
}
it("does not permit fallback for an installed bundle's empty version", async () => {
  m.rpc.mockImplementation(async (name: string) => ({ data: name === "feature_enabled" ? true : null, error: null }));
  const response = await getHandler()(req());
  expect(response.status).toBe(409);
  expect(m.render).not.toHaveBeenCalled();
});
it("does not permit fallback for a missing dependency of the installed bundle", async () => {
  m.rpc.mockImplementation(async (name: string) => ({
    data: name === "feature_enabled" ? true : null,
    error: name === "report_pdf_bundle" ? { code: "PGRST202", message: "Could not find the function public.other_dependency() in the schema cache" } : null,
  }));
  const response = await getHandler()(req());
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ code: "PDF_BUNDLE_FAILED" });
});
it("logs exact report release before returning PDF bytes", async () => {
  const r = await getHandler()(req());
  expect(r.headers.get("Content-Type")).toBe("application/pdf");
  expect(r.headers.get("Content-Disposition")).toContain("Summit%20Dermatology%20Partners%20-%20RevControl%20Audit%20-%202026-11-12.pdf");
  expect(m.rpc).toHaveBeenCalledWith(
    "log_event",
    expect.objectContaining({ p_entity: "reports", p_entity_id: ids.report_id }),
  );
});
it("blocks PDF release on log failure", async () => {
  m.rpc.mockImplementation(async (name: string) => ({
    data:
      name === "feature_enabled"
        ? true
        : name === "report_pdf_bundle"
          ? { report_id: ids.report_id, version: 7, report: { template: "rcm_ar_audit" } }
          : null,
    error: name === "log_event" ? {} : null,
  }));
  expect((await getHandler()(req())).status).toBe(503);
});

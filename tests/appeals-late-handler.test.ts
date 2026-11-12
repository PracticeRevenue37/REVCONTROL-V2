import { beforeEach, expect, it, vi } from "vitest";
import { TEMPLATES } from "@/lib/appeals/letters";

const f = vi.hoisted(() => ({ rpc: vi.fn(), insert: vi.fn() }));
vi.mock("@/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: async () => ({
    db: { rpc: f.rpc },
    ctx: { role: "admin" },
    user: { id: "synthetic" },
  }),
  takeRate: async () => true,
}));
vi.mock("@/backend/fns/_shared/phi-keys.server", () => ({
  decryptWithKey: async () => "Synthetic",
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => ({ insert: f.insert }) },
}));
import { handleAppeals } from "@/backend/fns/appeals.server";
import { letterPdf } from "@/backend/fns/appeals.server";

const id = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-12T10:00:00Z"));
  f.insert.mockResolvedValue({ error: null });
  f.rpc.mockImplementation(async (fn: string) => ({
    error: null,
    data:
      fn === "appeal_letter_source"
        ? {
            org_id: id,
            appeal_id: id,
            letter_category: "medical_necessity",
            letter_text: TEMPLATES.medical_necessity,
            appeal_deadline: "2026-11-10",
            practice: "Synthetic TEST",
            payer: "Synthetic payer",
            cpt: "11102",
            denied_amount: 100,
            charge: 120,
            dos: "2026-10-01",
          }
        : null,
  }));
});
import { afterEach } from "vitest";
afterEach(() => vi.useRealTimers());
const request = (body: object) =>
  new Request("https://example.test/appeals", { method: "POST", body: JSON.stringify(body) });

it("saves a late generated letter without the false deadline claim", async () => {
  expect((await handleAppeals(request({ action: "generate", appeal_id: id }))).status).toBe(200);
  const saved = f.rpc.mock.calls.find(([fn]) => fn === "appeal_save_letter")?.[1];
  expect(saved?.p_text).not.toContain("submitted before the appeal deadline");
  expect(saved?.p_text).toContain("{{DENIED_AMOUNT}}");
});

it.each([undefined, "both"])(
  "refuses missing/invalid authorization choice %s before saving",
  async (basis) => {
    const source = f.rpc.getMockImplementation();
    f.rpc.mockImplementation(async (fn: string, ...args: unknown[]) => {
      const result = await source?.(fn, ...args);
      return fn === "appeal_letter_source"
        ? { ...result, data: { ...result.data, letter_category: "authorization" } }
        : result;
    });
    expect(
      (
        await handleAppeals(
          request({ action: "generate", appeal_id: id, authorization_basis: basis, use_ai: true }),
        )
      ).status,
    ).toBe(400);
    expect(f.rpc.mock.calls.some(([fn]) => fn === "appeal_save_letter")).toBe(false);
  },
);

it.each(["obtained", "urgent", "neither"])(
  "saves deterministic authorization basis %s even with AI selected",
  async (basis) => {
    const source = f.rpc.getMockImplementation();
    f.rpc.mockImplementation(async (fn: string, ...args: unknown[]) => {
      const result = await source?.(fn, ...args);
      return fn === "appeal_letter_source"
        ? { ...result, data: { ...result.data, letter_category: "authorization" } }
        : result;
    });
    const response = await handleAppeals(
      request({ action: "generate", appeal_id: id, authorization_basis: basis, use_ai: true }),
    );
    expect(response.status).toBe(200);
    expect((await response.json()).ai).toBe(false);
    expect(f.rpc.mock.calls.find(([fn]) => fn === "appeal_save_letter")?.[1].p_ai).toBe(false);
  },
);

it("blocks download of a legacy mixed authorization letter before writing a download event", async () => {
  const source = f.rpc.getMockImplementation();
  f.rpc.mockImplementation(async (fn: string, ...args: unknown[]) => {
    const result = await source?.(fn, ...args);
    return fn === "appeal_letter_source"
      ? {
          ...result,
          data: {
            ...result.data,
            letter_category: "authorization",
            letter_text: TEMPLATES.authorization,
          },
        }
      : result;
  });
  expect((await handleAppeals(request({ action: "download", appeal_ids: [id] }))).status).toBe(422);
  expect(f.insert).not.toHaveBeenCalled();
});

it("PDF retains Unicode and separates CRLF fields into distinct text positions", async () => {
  vi.useRealTimers();
  const bytes = await letterPdf(
    "Synthetic",
    "Practice\r\nGroup NPI: 1234567893\r\n\r\nTo: Test Payer\r\n\r\n§ Evidence — confirmed\r\n\r\nSincerely,\r\nDr Test\r\non behalf of Practice",
  );
  const proxy = await (await import("unpdf")).getDocumentProxy(bytes);
  const page = await proxy.getPage(1);
  const content = await page.getTextContent();
  const items = content.items.filter(
    (item): item is typeof item & { str: string; transform: number[] } => "str" in item,
  );
  expect(items.find((i) => i.str === "Practice")?.transform[5]).toBeGreaterThan(
    items.find((i) => i.str.startsWith("Group NPI"))?.transform[5] ?? 0,
  );
  expect(items.some((i) => i.str === "§ Evidence — confirmed")).toBe(true);
  expect(items.find((i) => i.str === "Dr Test")?.transform[5]).toBeGreaterThan(
    items.find((i) => i.str === "on behalf of Practice")?.transform[5] ?? 0,
  );
});

it.each(["Letter wording may not contain numbers", "Letter text is not valid", "Not allowed"])(
  "returns the known save refusal %s without retrying",
  async (message) => {
    const source = f.rpc.getMockImplementation();
    f.rpc.mockImplementation(async (fn: string, ...args: unknown[]) =>
      fn === "appeal_save_letter" ? { error: { code: "P0001", message } } : source?.(fn, ...args),
    );
    const response = await handleAppeals(request({ action: "generate", appeal_id: id }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: message });
    expect(f.rpc.mock.calls.filter(([fn]) => fn === "appeal_save_letter")).toHaveLength(1);
    expect(f.insert).not.toHaveBeenCalled();
  },
);

it.each([
  { code: "P0001", message: "synthetic-private-detail" },
  { code: "23514", message: "Letter wording may not contain numbers" },
])("hides unknown save errors %j", async (error) => {
  const source = f.rpc.getMockImplementation();
  f.rpc.mockImplementation(async (fn: string, ...args: unknown[]) =>
    fn === "appeal_save_letter" ? { error } : source?.(fn, ...args),
  );
  const response = await handleAppeals(request({ action: "generate", appeal_id: id }));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "Could not save the letter." });
});

it.each([1, 2])(
  "downloads %s saved late letter(s) without rewriting stored letters",
  async (count) => {
    vi.useRealTimers();
    const response = await handleAppeals(
      request({ action: "download", appeal_ids: Array(count).fill(id) }),
    );
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.mime).toBe(count === 1 ? "application/pdf" : "application/zip");
    const bytes = Uint8Array.from(atob(result.base64), (c) => c.charCodeAt(0));
    const files = count === 1 ? [bytes] : Object.values((await import("fflate")).unzipSync(bytes));
    for (const file of files) {
      const pdf = await (await import("unpdf")).getDocumentProxy(file);
      const { text } = await (await import("unpdf")).extractText(pdf, { mergePages: true });
      const content = String(text);
      expect(content).not.toContain("submitted before the appeal deadline");
      expect(content).toContain("$100.00");
    }
    expect(f.rpc.mock.calls.some(([fn]) => fn === "appeal_save_letter")).toBe(false);
    expect(f.insert).toHaveBeenCalledTimes(count);
  },
);

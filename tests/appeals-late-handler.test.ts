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
const contact = {
  practice_address: "123 Fictional Way\nTestville, NY 10001",
  practice_phone: "212-555-0100",
  payer_address: "456 Example Avenue\nAlbany, NY 12201",
  payer: "Synthetic payer",
  letter_date: "2026-11-12",
  member_id: "TEST-MEMBER-001",
  patient_dob: "1980-02-03",
  signer_npi: "1245319599",
};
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
            provider: "Dr Sarah Synthetic",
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

it("checks missing fields before generation without returning patient details or saving", async () => {
  const response = await handleAppeals(request({ action: "readiness", appeal_id: id }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ warnings: [
    "Member ID is not on file.",
    "Patient date of birth is not on file.",
    "The signing provider’s individual NPI is not on file; the group NPI will not be used in the signature.",
  ] });
  expect(f.rpc.mock.calls.map(([fn]) => fn)).toEqual(["appeal_letter_source"]);
  expect(f.insert).not.toHaveBeenCalled();
});

it("readiness preserves source authorization refusals", async () => {
  f.rpc.mockResolvedValue({ error: { code: "42501" }, data: null });
  expect((await handleAppeals(request({ action: "readiness", appeal_id: id }))).status).toBe(403);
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
            letter_text:
              TEMPLATES.authorization +
              " Authorization was obtained before service or the service was urgent.",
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
}, 20_000);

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
      request({
        action: "download",
        appeal_ids: Array(count).fill(id),
        correspondence: { [id]: contact },
      }),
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
  20_000,
);

it("never invokes AI for any payer letter, even when requested", async () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const response = await handleAppeals(
    request({ action: "generate", appeal_id: id, use_ai: true }),
  );
  expect(response.status).toBe(200);
  expect((await response.json()).ai).toBe(false);
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
});
it.each([1, 2])("downloads %s letter(s) without a linked provider using transient individual NPI", async count => {
  vi.useRealTimers();
  const source = f.rpc.getMockImplementation();
  f.rpc.mockImplementation(async (fn: string, ...args: unknown[]) => {
    const result = await source?.(fn, ...args);
    return fn === "appeal_letter_source"
      ? { ...result, data: { ...result.data, provider: null, provider_npi: null, group_npi: "1234567893" } }
      : result;
  });
  const response = await handleAppeals(request({ action: "download", appeal_ids: Array(count).fill(id), correspondence: { [id]: contact } }));
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.mime).toBe(count === 1 ? "application/pdf" : "application/zip");
  const bytes = Uint8Array.from(atob(result.base64), c => c.charCodeAt(0));
  const files = count === 1 ? [bytes] : Object.values((await import("fflate")).unzipSync(bytes));
  expect(files).toHaveLength(count);
  for (const file of files) {
    const { text } = await (await import("unpdf")).extractText(file, { mergePages: true });
    expect(String(text)).toContain("1245319599");
  }
  expect(f.insert).toHaveBeenCalledTimes(count);
  expect(f.rpc.mock.calls.some(([fn]) => fn === "appeal_save_letter")).toBe(false);
}, 20_000);
it("still rejects a group NPI without a linked provider before download logging", async () => {
  const source = f.rpc.getMockImplementation();
  f.rpc.mockImplementation(async (fn: string, ...args: unknown[]) => {
    const result = await source?.(fn, ...args);
    return fn === "appeal_letter_source"
      ? { ...result, data: { ...result.data, provider: null, group_npi: "1234567893" } }
      : result;
  });
  const response = await handleAppeals(request({ action: "download", appeal_ids: [id], correspondence: { [id]: { ...contact, signer_npi: "1234567893" } } }));
  expect(response.status).toBe(400);
  expect(f.insert).not.toHaveBeenCalled();
});
it.each(["member_id", "patient_dob", "signer_npi"] as const)("rejects empty %s before PDF generation or download logging", async key => {
  const response = await handleAppeals(request({ action: "download", appeal_ids: [id], correspondence: { [id]: { ...contact, [key]: "" } } }));
  expect(response.status).toBe(400);
  expect(f.insert).not.toHaveBeenCalled();
  expect(f.rpc.mock.calls.some(([fn]) => fn === "appeal_save_letter")).toBe(false);
});
it("keeps a standard Summit-sized body, closing and enclosure on the first page", async () => {
  vi.useRealTimers();
  const { practiceLetter } = await import("@/lib/appeals/correspondence");
  const source = { practice: "Summit Dermatology Partners (TEST)", payer: contact.payer, provider: "Dr Sarah Synthetic", group_npi: "1234567893", cpt: "99205", modifiers: "25", units: 1, carc: "50", icd10: "L700", patient_name: "Alex Synthetic (TEST)", patient_account: "SUMMIT-TEST-001", claim_number: "SUMMIT-TEST-APPEAL-001", dos: "2026-10-01", charge: 210.5, denied_amount: 180.25, denial_date: "2026-11-01", appeal_deadline: "2026-12-01" };
  const bytes = await letterPdf("Synthetic", practiceLetter(TEMPLATES.medical_necessity, source, { ...contact, signer_credentials: "MD" }));
  const pdf = await (await import("unpdf")).getDocumentProxy(bytes);
  expect(pdf.numPages).toBe(1);
  const { text } = await (await import("unpdf")).extractText(pdf, { mergePages: true });
  expect(text).toContain("Sarah Synthetic, MD");
  expect(text).toContain("Enclosure: Chart notes");
  expect(text).toContain("We ask that you reprocess");
}, 20_000);

it.each([undefined, { ...contact, payer: "Other payer" }, { ...contact, practice_phone: "" }])(
  "rejects missing, wrong-payer or incomplete correspondence before a PDF event",
  async (value) => {
    const response = await handleAppeals(
      request({ action: "download", appeal_ids: [id], correspondence: { [id]: value } }),
    );
    expect(response.status).toBe(400);
    expect(f.insert).not.toHaveBeenCalled();
  },
);

it("uses different confirmed payer addresses for separate ZIP letters", async () => {
  vi.useRealTimers();
  const other = "22222222-2222-4222-8222-222222222222";
  const source = f.rpc.getMockImplementation();
  f.rpc.mockImplementation(async (fn: string, ...args: unknown[]) => {
    const result = await source?.(fn, ...args);
    return fn === "appeal_letter_source" && (args[0] as { p_appeal: string }).p_appeal === other
      ? { ...result, data: { ...result.data, payer: "Other payer" } }
      : result;
  });
  const response = await handleAppeals(
    request({
      action: "download",
      appeal_ids: [id, other],
      correspondence: {
        [id]: contact,
        [other]: { ...contact, payer: "Other payer", payer_address: "789 Separate Road\nAlbany, NY 12201" },
      },
    }),
  );
  expect(response.status).toBe(200);
  const result = await response.json();
  const bytes = Uint8Array.from(atob(result.base64), (c) => c.charCodeAt(0));
  const files = Object.values((await import("fflate")).unzipSync(bytes));
  const texts = await Promise.all(
    files.map(async (file) =>
      String((await (await import("unpdf")).extractText(file, { mergePages: true })).text),
    ),
  );
  expect(texts[0]).toContain("456 Example Avenue");
  expect(texts[0]).not.toContain("789 Separate Road");
  expect(texts[1]).toContain("789 Separate Road");
  expect(texts[1]).not.toContain("456 Example Avenue");
}, 20_000);

it("rejects unsupported glyphs instead of replacing them", async () => {
  vi.useRealTimers();
  await expect(letterPdf("ignored", "Practice\nUnsupported 🧬")).rejects.toThrow(
    "APPEAL_PDF_UNSUPPORTED_CHARACTER",
  );
}, 20_000);

it("keeps a multipage signature together and prints truthful counters", async () => {
  vi.useRealTimers();
  const bytes = await letterPdf(
    "ignored",
    "Practice\n" +
      "A".repeat(1100) +
      "\n\n" +
      "Evidence § confirmed — record retained – payer review.\n".repeat(85) +
      "\nSincerely,\n\nDr Example\nNPI: 2222222222\non behalf of Practice",
  );
  const pdf = await (await import("unpdf")).getDocumentProxy(bytes);
  expect(pdf.numPages).toBeGreaterThan(1);
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent();
    const text = content.items
      .filter((item) => "str" in item)
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    expect(text).toContain(`Page ${i} of ${pdf.numPages}`);
    if (text.includes("Sincerely,")) {
      expect(text).toContain("Dr Example");
      expect(text).toContain("on behalf of Practice");
    }
  }
}, 20_000);

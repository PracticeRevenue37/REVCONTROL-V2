import { describe, expect, it } from "vitest";
import { extractText } from "unpdf";
import { baaPdf } from "../src/backend/fns/email-delivery.server";
import { baaSample } from "./fixtures/baa-sample";
import {
  BAA_20261110_TITLE,
  BAA_20261110_DATE,
  BAA_20261110_SECTIONS,
  BAA_20261110_SIGNATURE_ROWS,
} from "../src/data/baa/2026-11-10";

const layoutOnly = (text: string) => text.replace(/\s/g, "");

describe("signed BAA PDF fidelity", () => {
  it("extracts every canonical prose character in order, including legal punctuation", async () => {
    const bytes = Uint8Array.from(atob(await baaPdf(baaSample)), (c) => c.charCodeAt(0));
    const result = await extractText(bytes, { mergePages: false });
    const text = result.text.map((page) => page.replace(
      /REVLENS by UControl Billing · Revenue Cycle Management[\s\S]*?Agreement ID: [^\n]+/g, "",
    )).join("\n");
    const extracted = layoutOnly(text);
    expect(extracted).toContain(layoutOnly(BAA_20261110_TITLE));
    expect(extracted).toContain(layoutOnly(BAA_20261110_DATE));
    const prose = BAA_20261110_SECTIONS.map(([heading, body]) => `${heading}\n${body}`).join("\n");
    const start = extracted.indexOf(layoutOnly(BAA_20261110_SECTIONS[0]?.[0] ?? ""));
    const end = extracted.indexOf("Signatures", start + layoutOnly(prose).length);
    expect(extracted.slice(start, end)).toBe(layoutOnly(prose));
    // Every literal signature cell is retained; client placeholders are intentionally filled.
    for (const [label, businessAssociate] of BAA_20261110_SIGNATURE_ROWS) {
      expect(extracted).toContain(
        layoutOnly(`${label} - Business Associate: ${businessAssociate}`),
      );
    }
    for (const value of Object.values(baaSample.details))
      expect(extracted).toContain(layoutOnly(value));
    expect(text).toContain("§ 160.103");
    expect(text).toContain("— UControl Billing");
    expect(text).toContain("164.514(a)–");
  }, 20_000);

  it("refuses unsupported characters instead of deleting or replacing them", async () => {
    await expect(baaPdf({ ...baaSample, practice: "Synthetic 🧪" })).rejects.toThrow(
      "BAA_PDF_UNSUPPORTED_CHARACTER",
    );
  });

  it("retains the version and agreement identity on every PDF page", async () => {
    const bytes = Uint8Array.from(atob(await baaPdf(baaSample)), (c) => c.charCodeAt(0));
    const { text, totalPages } = await extractText(bytes, { mergePages: false });
    expect(totalPages).toBeGreaterThan(1);
    for (const [index, page] of text.entries()) {
      expect(page).toContain(`Page ${index + 1} of ${totalPages}`);
      expect(page).toContain(`BAA ${baaSample.version}`);
      expect(page).toContain(`Agreement ID: ${baaSample.agreementId}`);
    }
  }, 20_000);
});

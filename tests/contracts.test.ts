import { describe, expect, it } from "vitest";
import { contractSchema, termsSchema } from "@/lib/contracts/schema";
import { parseContractCsv } from "@/backend/fns/contracts.server";
const base = {
  payer_id: "11111111-1111-4111-8111-111111111111",
  effective_from: "2026-01-01",
  effective_to: "2026-12-31",
  basis: "schedule",
  multiplier: 1.2,
  locality: "00",
  plan_type: "commercial",
  source: "Synthetic contract only",
  terms: { modifiers: [], reductions: [], carve_outs: [] },
  rates: [{ cpt: "99213", rate: 120, setting: "both", modifier: "" }],
};
describe("contract validation", () => {
  it("requires applicable effective dates", () => {
    expect(contractSchema.safeParse(base).success).toBe(true);
    expect(contractSchema.safeParse({ ...base, effective_to: "2025-12-31" }).success).toBe(false);
    expect(contractSchema.safeParse({ ...base, effective_from: "2026-02-30" }).success).toBe(false);
  });
  it("requires schedule rates and rejects duplicate matches", () => {
    expect(contractSchema.safeParse({ ...base, rates: [] }).success).toBe(false);
    expect(
      contractSchema.safeParse({ ...base, rates: [...base.rates, ...base.rates] }).success,
    ).toBe(false);
  });
  it("rejects duplicate modifier application order", () =>
    expect(
      termsSchema.safeParse({
        modifiers: [
          { modifier: "50", factor: 1.5, order: 0 },
          { modifier: "51", factor: 0.5, order: 0 },
        ],
      }).success,
    ).toBe(false));
  it("rejects a procedure in two reduction groups", () =>
    expect(
      termsSchema.safeParse({
        reductions: [
          { group: "A", codes: ["11102"], factors: [1, 0.5] },
          { group: "B", codes: ["11102"], factors: [1, 0.5] },
        ],
      }).success,
    ).toBe(false));
  it("accepts explicit 59 exemption, not automatic waiver", () => {
    const t = termsSchema.parse({
      reductions: [
        { group: "A", codes: ["11102", "11104"], factors: [1, 0.5], exempt_modifiers: ["59"] },
      ],
    });
    expect(t.reductions[0].exempt_modifiers).toEqual(["59"]);
    expect(
      termsSchema.parse({ reductions: [{ group: "A", codes: ["11102"], factors: [1, 0.5] }] })
        .reductions[0].exempt_modifiers,
    ).toEqual([]);
  });
  it("parses synthetic schedule and rejects executable content", async () => {
    const r = await parseContractCsv(
      new TextEncoder().encode("CPT,Rate,Modifier,Setting\n99213,120,,nonfacility\n"),
    );
    expect(r[0].rate).toBe(120);
    await expect(
      parseContractCsv(new TextEncoder().encode("<script>alert(1)</script>")),
    ).rejects.toThrow();
  });
  it("rejects missing schedule rates rather than inventing zero allowance", async () => {
    for (const rate of ["", "   "])
      await expect(
        parseContractCsv(new TextEncoder().encode(`CPT,Rate\n99213,${rate}\n`)),
      ).rejects.toThrow("RATE_REQUIRED");
  });
  it("accepts an explicitly documented zero schedule rate", async () =>
    expect((await parseContractCsv(new TextEncoder().encode("CPT,Rate\n99213,0\n")))[0].rate).toBe(
      0,
    ));
});

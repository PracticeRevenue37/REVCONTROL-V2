import { z } from "zod";
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{5}$/);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
  });
export const rateSchema = z.object({
  cpt: code,
  modifier: z
    .string()
    .regex(/^([A-Z0-9]{2})?$/)
    .default(""),
  setting: z.enum(["both", "facility", "nonfacility"]).default("both"),
  rate: z.number().finite().nonnegative(),
});
export const termsSchema = z
  .object({
    modifiers: z
      .array(
        z.object({
          modifier: z.string().regex(/^[A-Z0-9]{2}$/),
          factor: z.number().positive().max(10),
          order: z.number().int().nonnegative(),
        }),
      )
      .max(20)
      .default([]),
    reductions: z
      .array(
        z.object({
          group: z.string().min(1).max(50),
          codes: z.array(code).max(500),
          use_mpi2: z.boolean().default(false),
          factors: z.array(z.number().min(0).max(1)).min(1).max(10),
          exempt_modifiers: z.array(z.string().regex(/^[A-Z0-9]{2}$/)).default([]),
        }),
      )
      .max(10)
      .default([]),
    carve_outs: z
      .array(
        z.object({
          cpt: code,
          rate: z.number().nonnegative(),
          exempt_reduction: z.boolean().default(true),
        }),
      )
      .max(500)
      .default([]),
  })
  .superRefine((t, ctx) => {
    for (const key of ["modifier", "order"] as const)
      if (new Set(t.modifiers.map((m) => m[key])).size !== t.modifiers.length)
        ctx.addIssue({ code: "custom", message: "Modifier order and codes must be unique" });
    if (new Set(t.reductions.map((r) => r.group)).size !== t.reductions.length)
      ctx.addIssue({ code: "custom", message: "Reduction groups must be unique" });
    const codes = t.reductions.flatMap((r) => r.codes);
    if (new Set(codes).size !== codes.length)
      ctx.addIssue({ code: "custom", message: "A code can belong to only one reduction group" });
    if (t.reductions.filter((r) => r.use_mpi2).length > 1)
      ctx.addIssue({ code: "custom", message: "Only one MPI-2 group permitted" });
    if (new Set(t.carve_outs.map((r) => r.cpt)).size !== t.carve_outs.length)
      ctx.addIssue({ code: "custom", message: "Duplicate carve-outs" });
  });
export const contractSchema = z
  .object({
    payer_id: z.string().uuid(),
    effective_from: date,
    effective_to: z.union([date, z.literal("")]).optional(),
    basis: z.enum(["medicare", "schedule"]),
    multiplier: z.number().positive().max(10),
    locality: z.string().trim().min(1).max(20),
    plan_type: z.enum(["commercial", "medicare_advantage", "medicare", "medicaid"]),
    terms: termsSchema,
    rates: z.array(rateSchema).max(15000),
    source: z.string().trim().min(5).max(500),
  })
  .superRefine((c, ctx) => {
    if (c.effective_to && c.effective_to < c.effective_from)
      ctx.addIssue({ code: "custom", message: "End date precedes start date" });
    if (c.basis === "schedule" && !c.rates.length)
      ctx.addIssue({ code: "custom", message: "Fee schedule required" });
    const keys = c.rates.map((r) => `${r.cpt}:${r.modifier}:${r.setting}`);
    if (new Set(keys).size !== keys.length)
      ctx.addIssue({ code: "custom", message: "Duplicate rate keys" });
  });
export type ContractInput = z.infer<typeof contractSchema>;
export type Contract = ContractInput & { id: string; version: number; active: boolean };
export type Calculation = {
  claim_ref: string;
  payer: string;
  cpt: string;
  dos: string;
  expected: number | null;
  allowed: number | null;
  variance: number | null;
  flagged: boolean;
  trace: {
    status: string;
    steps: {
      step: string;
      amount?: number;
      factor?: number;
      units?: number;
      rank?: number;
      reference?: unknown;
    }[];
  };
};
export type ContractDashboard = {
  contracts: Contract[];
  benchmark: number;
  run_id: string | null;
  total_variance: number;
  unavailable_lines: number;
  lines: Calculation[];
  by_month: { month: string; payer: string; cpt: string; lines: number; variance: number }[];
};
export type HealthRow = {
  payer: string;
  cpt: string;
  setting: string;
  version: number;
  medicare_pct: number | null;
  benchmark: number;
  status: string;
};

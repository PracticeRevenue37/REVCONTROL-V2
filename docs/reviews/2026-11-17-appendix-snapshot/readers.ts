// PROPOSAL ONLY. Planned destination: src/lib/report-appendix.ts.
import { z } from "zod";
import type { RcmAppendix } from "@/lib/report-to-rcm";

const identity = z.object({
  report_id: z.string().uuid(),
  run_id: z.string().uuid(),
  version: z.number().int().positive(),
});
export type ReportIdentity = z.infer<typeof identity>;
const row = z.object({
  claim_number: z.string().nullable(),
  dos: z.string().nullable(),
  cpt: z.string().nullable(),
  modifiers: z.string().nullable(),
  payer: z.string().nullable(),
  billed: z.number().nullable(),
  allowed: z.number().nullable(),
  paid: z.number().nullable(),
  expected: z.number().nullable(),
  variance: z.number().nullable(),
  denial_category: z.string().nullable(),
  appeal_deadline: z.string().nullable(),
});
const bundle = identity.extend({
  source: z.enum(["snapshot", "legacy_live"]),
  denials: z.array(row),
  underpayments: z.array(row),
});
type AppendixParams = { p_report: string; p_run: string; p_version: number };
type AppendixCall = (params: AppendixParams) => PromiseLike<{ data: unknown; error: unknown }>;

export function matchesReport(a: ReportIdentity, b: ReportIdentity) {
  return a.report_id === b.report_id && a.run_id === b.run_id && a.version === b.version;
}

export async function readAppendices(
  call: AppendixCall,
  requested: ReportIdentity,
): Promise<RcmAppendix & { source: "snapshot" | "legacy_live" }> {
  const id = identity.parse(requested);
  const { data, error } = await call({
    p_report: id.report_id,
    p_run: id.run_id,
    p_version: id.version,
  });
  const parsed = bundle.safeParse(data);
  if (error || !parsed.success || !matchesReport(parsed.data, id))
    throw new Error("The appendices for this report version are unavailable.");
  const { denials, underpayments, source } = parsed.data;
  return { denials, underpayments, source };
}

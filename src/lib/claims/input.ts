import { z } from "zod";
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
  });
export const draftLineSchema = z.object({
  line_no: z.number().int().positive(),
  cpt: z.string().trim().toUpperCase().max(10),
  modifiers: z.array(z.string().trim().toUpperCase().max(4)).max(8),
  units: z.number().finite().min(0).max(99999),
  icd10: z
    .array(
      z
        .string()
        .trim()
        .toUpperCase()
        .transform((s) => s.replace(/\./g, "")),
    )
    .max(12),
  dos: date,
  auth_number: z.string().trim().max(100).optional(),
  auth_action: z.enum(["keep", "replace", "clear"]).optional(),
});
export const draftSchema = z
  .object({
    claim_number: z.string().trim().min(1).max(200),
    patient_key: z.string().trim().max(500),
    payer: z.string().trim().max(200),
    rendering_npi: z.string().trim().max(20),
    dos: date,
    pos: z.string().trim().max(2),
    lines: z.array(draftLineSchema).min(1).max(100),
  })
  .refine(
    (c) => new Set(c.lines.map((l) => l.line_no)).size === c.lines.length,
    "Duplicate line numbers",
  );
export type DraftInput = z.infer<typeof draftSchema>;

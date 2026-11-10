import { z } from "zod";

export const regressionSetSchema = z
  .object({
    summary: z.object({
      cases: z.literal(204),
      positives: z.object({
        overcoded_em: z.literal(52),
        undercoded_em: z.literal(45),
        unsupported_mod25: z.literal(69),
      }),
      clean_controls: z.literal(45),
    }),
    cases: z
      .array(
        z.object({
          claim: z.string(),
          billed: z.array(
            z.object({
              cpt: z.string(),
              modifiers: z.array(z.string()),
              units: z.number(),
              dx: z.array(z.string()),
            }),
          ),
          note_text: z
            .string()
            .refine((note) =>
              note.includes("SYNTHETIC TEST RECORD - FICTIONAL PATIENT - NOT REAL PHI"),
            ),
          expected: z.object({
            overcoded_em: z.boolean(),
            undercoded_em: z.boolean(),
            unsupported_mod25: z.boolean(),
          }),
        }),
      )
      .length(204),
  })
  .superRefine((set, ctx) => {
    if (new Set(set.cases.map((c) => c.claim)).size !== 204)
      ctx.addIssue({ code: "custom", message: "Duplicate cases" });
    for (const type of ["overcoded_em", "undercoded_em", "unsupported_mod25"] as const) {
      if (set.cases.filter((c) => c.expected[type]).length !== set.summary.positives[type])
        ctx.addIssue({ code: "custom", message: "Answer count mismatch" });
    }
    if (set.cases.filter((c) => !Object.values(c.expected).some(Boolean)).length !== 45)
      ctx.addIssue({ code: "custom", message: "Control count mismatch" });
  });

export const comparisonPromptsSchema = z
  .array(
    z.object({ version: z.number(), model: z.string(), body: z.string(), body_md5: z.string() }),
  )
  .length(2);

export function syntheticClinicalNote(note: string) {
  // Fictional identifiers are still unnecessary for coding and are never sent to the provider.
  return note
    .split("\n")
    .filter(
      (line) =>
        !/^(Patient|DOB|Account|Phone|Address|Rendering provider|Electronically signed):/.test(
          line,
        ),
    )
    .join("\n");
}

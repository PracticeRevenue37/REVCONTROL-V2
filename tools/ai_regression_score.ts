/** Pure scoring for the chart-review AI regression set (PRD 16.3). No network, no PHI. */
export type Expected = { em: string | null; procedures: string[] };
export type Review = {
  em_review?: {
    variance?: string;
    supported_code?: string | null;
    billed_code?: string | null;
  } | null;
  procedure_review?: { billed_cpt?: string; supported_cpt?: string | null; variance?: string }[];
};

/** The E/M code the model says the note supports. */
export function emCode(r: Review | null, billedEm: string | null): string | null {
  const e = r?.em_review;
  if (!e) return null;
  if (e.variance === "match") return billedEm;
  return e.supported_code ?? null;
}

/** Procedure codes the model says are supported (billed code when it matches). */
export function procCodes(r: Review | null): string[] {
  return (r?.procedure_review ?? [])
    .filter((p) => p.variance !== "unsupported")
    .map((p) => (p.variance === "match" || !p.supported_cpt ? p.billed_cpt : p.supported_cpt) ?? "")
    .filter((c) => c && !/^992\d\d$/.test(c));
}

export function score(
  cases: { expected: Expected; billedEm: string | null; review: Review | null }[],
) {
  let emTotal = 0,
    emOk = 0,
    prTotal = 0,
    prOk = 0;
  for (const c of cases) {
    if (c.expected.em) {
      emTotal++;
      if (emCode(c.review, c.billedEm) === c.expected.em) emOk++;
    }
    const got = new Set(procCodes(c.review));
    const expected = new Set(c.expected.procedures);
    for (const p of expected) {
      prTotal++;
      if (got.has(p)) prOk++;
    }
    for (const p of got) if (!expected.has(p)) prTotal++;
  }
  // Do not round a below-target result up to the promotion threshold.
  const pct = (a: number, b: number) => (b ? (a / b) * 100 : 100);
  return {
    em_pct: pct(emOk, emTotal),
    procedure_pct: pct(prOk, prTotal),
    em_total: emTotal,
    procedure_total: prTotal,
    failed_cases: cases.filter((c) => !c.review).length,
    em: `${emOk}/${emTotal}`,
    procedures: `${prOk}/${prTotal}`,
  };
}

export function passes(
  s: {
    em_pct: number;
    procedure_pct: number;
    em_total: number;
    procedure_total: number;
    failed_cases: number;
  },
  t: { em_pct: number; procedure_pct: number },
) {
  return (
    s.em_total > 0 &&
    s.procedure_total > 0 &&
    s.failed_cases === 0 &&
    s.em_pct >= t.em_pct &&
    s.procedure_pct >= t.procedure_pct
  );
}

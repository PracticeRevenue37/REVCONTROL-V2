export type CertificationCase = {
  case_id: string;
  score: { em_correct: boolean; procedures: { correct: boolean }[] };
  flags: unknown[];
};
export function chartV5Metrics(v4: CertificationCase[], v5: CertificationCase[]) {
  const baseline = new Map(v4.map((c) => [c.case_id, c]));
  const em = v5.filter((c) => c.score.em_correct).length;
  const procedures = v5.flatMap((c) => c.score.procedures);
  const procedureCorrect = procedures.filter((p) => p.correct).length;
  const regressions = v5.flatMap((c) => {
    const old = baseline.get(c.case_id);
    if (!old) return [`${c.case_id}:missing baseline`];
    return [...(old.score.em_correct && !c.score.em_correct ? [`${c.case_id}:E/M`] : []),
      ...old.score.procedures.flatMap((p, i) => p.correct && !c.score.procedures[i]?.correct ? [`${c.case_id}:procedure ${i + 1}`] : [])];
  });
  const complete = v4.length === 204 && v5.length === 204 && baseline.size === 204
    && new Set(v5.map((c) => c.case_id)).size === 204 && procedures.length === 133;
  return { complete, em: { correct: em, total: v5.length, percent: v5.length ? 100 * em / v5.length : null },
    procedures: { correct: procedureCorrect, total: procedures.length, percent: procedures.length ? 100 * procedureCorrect / procedures.length : null },
    flags_per_note: { v4: v4.length ? v4.reduce((s, c) => s + c.flags.length, 0) / v4.length : null,
      v5: v5.length ? v5.reduce((s, c) => s + c.flags.length, 0) / v5.length : null }, regressions,
    gates: { em: complete && em * 100 >= 90 * 204, procedures: complete && procedureCorrect * 100 >= 95 * 133,
      no_regressions: complete && regressions.length === 0 },
  };
}
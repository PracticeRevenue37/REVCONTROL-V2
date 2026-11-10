export const comparisonSeed = 20261110;
export const comparisonBatchSize = 25;

export function mixedCaseOrder(cases: { expected: Record<string, boolean> }[], seed = comparisonSeed) {
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const groups = new Map<string, number[]>();
  cases.forEach((c, index) => {
    const key = Object.values(c.expected).map(Number).join("");
    groups.set(key, [...(groups.get(key) ?? []), index]);
  });
  for (const group of groups.values()) {
    for (let i = group.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
  }
  const batches = Array.from({ length: Math.ceil(cases.length / comparisonBatchSize) }, () => [] as number[]);
  for (const group of groups.values()) {
    for (const index of group) {
      const eligible = batches.filter((batch) => batch.length < comparisonBatchSize);
      const smallest = eligible.reduce((a, b) => a.length <= b.length ? a : b);
      smallest.push(index);
    }
  }
  return batches.flat();
}
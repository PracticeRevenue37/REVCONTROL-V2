export const comparisonSeed = 20261110;
export const comparisonBatchSize = 25;

export function mixedCaseOrder(
  cases: { expected: Record<string, boolean> }[],
  seed = comparisonSeed,
) {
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
  const order = [...groups.values()].flat();
  for (let attempt = 0; attempt < 10000; attempt++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const types = Object.keys(cases[0]?.expected ?? {});
    let mixed = true;
    for (let offset = 0; offset < order.length; offset += comparisonBatchSize) {
      const batch = order.slice(offset, offset + comparisonBatchSize).map((i) => cases[i]);
      mixed &&=
        types.every((type) => batch.some((c) => c.expected[type])) &&
        batch.some((c) => !Object.values(c.expected).some(Boolean));
    }
    if (mixed) return order;
  }
  throw new Error("Cannot construct type-mixed batches");
}

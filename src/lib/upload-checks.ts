/** Browser copy suffixes do not make an upload a different report. */
export function uploadNameKey(name: string) {
  return name.trim().toLowerCase().replace(/\s*\(\d+\)(?=\.[^.]+$)/, '').replace(/[\s_-]+/g, '');
}

export function practiceMismatch(groupNpi: string | null, knownNpis: string[], billingNpis: string[], providerNpis: string[]) {
  const known = new Set(knownNpis.filter(Boolean));
  return (Boolean(groupNpi) && billingNpis.some(n => n && n !== groupNpi)) ||
    (known.size > 0 && providerNpis.some(n => n && !known.has(n)));
}
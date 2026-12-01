import type { Finding } from "@/types";

type DisplayFinding = Pick<Finding, "title" | "severity" | "dollar_impact"> & Partial<Finding> & { locked?: boolean };
const pair = (f: DisplayFinding) => typeof f.title === "string" ? f.title.match(/^(\w+) billed with (\w+) \(never allowed together\) on (\d+) encounters$/) : null;
const rank = { low: 0, medium: 1, high: 2, critical: 3 };

/** Group zero-dollar screening evidence only; retained findings and opportunity calculations stay unchanged. */
export function groupReportFindings<T extends DisplayFinding>(findings: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const f of findings) {
    if (Number(f.dollar_impact) !== 0 || f.locked || !f.severity) continue;
    const match = pair(f);
    const key = f.category === "dx_procedure_mismatch" ? "CO-11" : match ? `${match[1]} + ${match[2]}` : null;
    if (key) groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const replacements = new Map<T, T>();
  const removed = new Set<T>();
  for (const [key, members] of groups) {
    const sorted = [...members].sort((a, b) => String(a.title ?? "").localeCompare(String(b.title ?? "")) || (a.provider ?? "").localeCompare(b.provider ?? "") || (a.id ?? "").localeCompare(b.id ?? ""));
    const first = sorted[0];
    if (!first || members.length < 2) continue;
    const severity = sorted.reduce((s, f) => rank[f.severity] > rank[s] ? f.severity : s, first.severity);
    const total = sorted.reduce((n, f) => n + Number(pair(f)?.[3] ?? 0), 0);
    const title = key === "CO-11" ? "CO-11: diagnosis inconsistent with procedure" : `${key}: ${total} encounters (never allowed together)`;
    const detail = sorted.map(f => `${f.provider ? `${f.provider}: ` : ""}${f.title}${key === "CO-11" && f.detail ? `. ${f.detail}` : ""}`).join("; ");
    const priority = Math.max(...sorted.map(f => f.priority ?? 0));
    replacements.set(first, { ...first, title, detail, severity, priority, provider: null, provider_id: null });
    sorted.slice(1).forEach(f => removed.add(f));
  }
  return findings.filter(f => !removed.has(f)).map(f => replacements.get(f) ?? f)
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || Number(b.dollar_impact) - Number(a.dollar_impact) || String(a.title ?? "").localeCompare(String(b.title ?? "")) || (a.provider ?? "").localeCompare(b.provider ?? ""));
}
import type { Finding, ReportPayload } from "@/types";
import { reportWording } from "./report-wording";

type DisplayFinding = Pick<Finding, "title" | "severity" | "dollar_impact"> & Partial<Finding> & { locked?: boolean };
type NoPayerResponse = ReportPayload["no_payer_response"];
const pair = (f: DisplayFinding) => typeof f.title === "string" ? f.title.match(/^(\w+) billed with (\w+) \(never allowed together\) on (\d+) encounters$/) : null;
const co11 = (f: DisplayFinding) => typeof f.title === "string" ? f.title.match(/^CO-11:\s*([A-Z0-9]+)\s+billed with\s+([A-Z0-9.]+)\s+on\s+(\d+)\s+(?:claims?|lines?)$/i) : null;
const rank = { low: 0, medium: 1, high: 2, critical: 3 };
const usdShort = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** Group zero-dollar screening evidence only; retained findings and opportunity calculations stay unchanged. */
export function groupReportFindings<T extends DisplayFinding>(findings: T[], noPayerResponse?: NoPayerResponse): T[] {
  const groups = new Map<string, T[]>();
  const unresponded: T[] = [];
  for (const f of findings) {
    if (Number(f.dollar_impact) !== 0 || f.locked || !f.severity) continue;
    if (noPayerResponse && f.category === "unresponded_claims") {
      unresponded.push(f);
      continue;
    }
    const match = pair(f);
    const key = f.category === "dx_procedure_mismatch" ? "CO-11" : match ? `${match[1]} + ${match[2]}` : null;
    if (key) groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const replacements = new Map<T, T>();
  const removed = new Set<T>();
  if (noPayerResponse && unresponded.length > 0) {
    const sorted = [...unresponded].sort((a, b) => String(a.title ?? "").localeCompare(String(b.title ?? "")) || (a.id ?? "").localeCompare(b.id ?? ""));
    const first = sorted[0];
    if (first && noPayerResponse.claims > 0) {
      const severity = sorted.reduce((s, f) => rank[f.severity] > rank[s] ? f.severity : s, first.severity);
      const priority = Math.max(...sorted.map(f => f.priority ?? 0));
      const payers = noPayerResponse.by_payer.length;
      const title = `No payer response: ${noPayerResponse.claims} ${noPayerResponse.claims === 1 ? "claim" : "claims"} / ${usdShort(noPayerResponse.billed)} across ${payers} ${payers === 1 ? "payer" : "payers"}, rejected-open excluded`;
      const detail = `As of ${noPayerResponse.as_of}: ${noPayerResponse.by_payer.map(r => `${reportWording(r.payer)} ${r.claims} (${usdShort(r.billed)})`).join("; ")}. ${noPayerResponse.rejected_open} rejected-open ${noPayerResponse.rejected_open === 1 ? "claim" : "claims"} excluded.`;
      replacements.set(first, { ...first, title, detail, severity, priority, provider: null, provider_id: null });
      sorted.slice(1).forEach(f => removed.add(f));
    } else {
      sorted.forEach(f => removed.add(f));
    }
  }
  for (const [key, members] of groups) {
    const sorted = [...members].sort((a, b) =>
      (key === "CO-11" ? Number(co11(b)?.[3] ?? 0) - Number(co11(a)?.[3] ?? 0) : 0) ||
      String(a.title ?? "").localeCompare(String(b.title ?? "")) ||
      (a.provider ?? "").localeCompare(b.provider ?? "") ||
      (a.id ?? "").localeCompare(b.id ?? ""),
    );
    const first = sorted[0];
    if (!first || members.length < 2) continue;
    const severity = sorted.reduce((s, f) => rank[f.severity] > rank[s] ? f.severity : s, first.severity);
    const total = sorted.reduce((n, f) => n + Number((key === "CO-11" ? co11(f)?.[3] : pair(f)?.[3]) ?? 0), 0);
    const topCo = key === "CO-11" ? co11(first) : null;
    const title = key === "CO-11"
      ? (total > 0 && topCo
        ? `CO-11: ${total} ${total === 1 ? "line" : "lines"}, largest ${topCo[1]} with ${topCo[2]} (${topCo[3]} ${Number(topCo[3]) === 1 ? "claim" : "claims"})`
        : "CO-11: diagnosis inconsistent with procedure")
      : `${key}: ${total} encounters (never allowed together)`;
    // Compact slice list so per-provider/per-combination wording never reads as the whole count.
    const detail = key === "CO-11"
      ? `By combination: ${sorted.map(f => { const m = co11(f); return m ? `${m[1]} with ${m[2]} (${m[3]})` : String(f.title); }).join("; ")}${first.detail ? `. ${first.detail}` : ""}`
      : `By provider: ${sorted.map(f => `${f.provider ?? "Unassigned"} ${pair(f)?.[3] ?? ""}`.trim()).join("; ")}`;
    const priority = Math.max(...sorted.map(f => f.priority ?? 0));
    replacements.set(first, { ...first, title, detail, severity, priority, provider: null, provider_id: null });
    sorted.slice(1).forEach(f => removed.add(f));
  }
  return findings.filter(f => !removed.has(f)).map(f => replacements.get(f) ?? f)
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || Number(b.dollar_impact) - Number(a.dollar_impact) || (a.category ?? "").localeCompare(b.category ?? "") || String(a.title ?? "").localeCompare(String(b.title ?? "")) || (a.provider ?? "").localeCompare(b.provider ?? ""));
}
/** Provider-scoped wording for a single CO-11/NCCI slice, so it cannot be read as the practice total. */
export function providerIssueTitle(title: string): string {
  const f = { title } as DisplayFinding;
  const m = pair(f), c = co11(f);
  if (m) return `${m[1]} + ${m[2]} (never allowed together): ${m[3]} ${m[3] === "1" ? "encounter" : "encounters"} for this provider`;
  if (c) return `CO-11: ${c[1]} with ${c[2]} (${c[3]} ${c[3] === "1" ? "claim" : "claims"}) for this provider`;
  return title;
}

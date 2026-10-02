import type { ReactNode } from "react";

type Tone = "gray" | "green" | "amber" | "red" | "blue" | "brand";
const tones: Record<Tone, string> = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200", green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200", red: "bg-red-50 text-red-800 ring-red-200",
  blue: "bg-sky-50 text-sky-800 ring-sky-200", brand: "bg-brand-50 text-brand-800 ring-brand-200",
};
export function Badge({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[tone]}`}>{children}</span>;
}

/** Severity always shows a text label, so color is never the only signal (PRD 12.4). */
export function SeverityBadge({ severity }: { severity: string }) {
  const tone: Tone = severity === "critical" || severity === "high" ? "red" : severity === "medium" ? "amber" : "gray";
  return <Badge tone={tone}>{severity === "critical" ? "Critical" : severity.charAt(0).toUpperCase() + severity.slice(1)}</Badge>;
}

const FILE_STATUS: Record<string, [Tone, string]> = {
  uploaded: ["gray", "Waiting"], parsing: ["blue", "Parsing"], needs_mapping: ["amber", "Needs mapping"],
  parsed: ["green", "Ready"], failed: ["red", "Failed"],
};
export function FileStatusChip({ status }: { status: string }) {
  const [tone, label] = FILE_STATUS[status] ?? ["gray", status];
  return <Badge tone={tone}>{label}</Badge>;
}

import type { ReactNode } from "react";

type Tone = "gray" | "green" | "amber" | "red" | "blue" | "brand";
const tones: Record<Tone, string> = {
  gray: "ui-neutral",
  green: "ui-success",
  amber: "ui-warning",
  red: "ui-error",
  blue: "ui-info",
  brand: "ui-info",
};
export function Badge({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`ui-badge inline-flex items-center px-2 py-1 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** Severity always shows a text label, so color is never the only signal (PRD 12.4). */
export function SeverityBadge({ severity }: { severity: string }) {
  const tone: Tone =
    severity === "critical" || severity === "high"
      ? "red"
      : severity === "medium"
        ? "amber"
        : "gray";
  return (
    <Badge tone={tone}>
      {severity === "critical" ? "Critical" : severity.charAt(0).toUpperCase() + severity.slice(1)}
    </Badge>
  );
}

const FILE_STATUS: Record<string, [Tone, string]> = {
  uploaded: ["gray", "Waiting"],
  quarantined: ["amber", "Checking file"],
  parsing: ["blue", "Parsing"],
  needs_mapping: ["amber", "Needs mapping"],
  parsed: ["green", "Ready"],
  failed: ["red", "Failed"],
};
export function FileStatusChip({ status }: { status: string }) {
  const [tone, label] = FILE_STATUS[status] ?? ["gray", status];
  return <Badge tone={tone}>{label}</Badge>;
}

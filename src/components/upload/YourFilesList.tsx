import { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Download, Trash2 } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { SOURCE_LABEL } from "@/lib/connections";
import { REPORT_TYPE_LABEL, dateTime, num } from "@/lib/format";
import {
  EMPTY_TEMPLATE_MESSAGE,
  FILES_PER_SECTION,
  collectDetectedProviders,
  isEmptyTemplateUpload,
  organizeUploadedFiles,
  zipMemberStatusBadge,
  type DetectedProvider,
  type FileEntry,
  type FileGroupKey,
} from "@/lib/upload-files-view";
import type { FileRow } from "@/types";
import { SUPPLEMENTAL_DISABLED_CODE, SUPPLEMENTAL_DISABLED_MESSAGE } from "@/lib/supplemental-audit";
import { Alert, Badge, Button, FileStatusChip } from "@/components/ui";

type Props = {
  rows: FileRow[];
  busyCount: number;
  rateLimited: boolean;
  canRemove: boolean;
  canAddProvider: boolean;
  addingAllProviders?: boolean;
  onRetry: (id: string) => void;
  onRemove: (f: FileRow) => void;
  onErrorList: (f: FileRow) => void;
  onAddProvider: (u: { npi: string; name: string; fileId: string }) => void;
  onAddAllProviders?: (providers: DetectedProvider[]) => void;
};

function countSummary(counts: { ready: number; needsAttention: number; failed: number }) {
  const parts: string[] = [];
  if (counts.ready) parts.push(`${counts.ready} ready`);
  if (counts.needsAttention) parts.push(`${counts.needsAttention} needs attention`);
  if (counts.failed) parts.push(`${counts.failed} failed`);
  return parts.join(" · ") || "0 files";
}

export function YourFilesList({
  rows,
  busyCount,
  rateLimited,
  canRemove,
  canAddProvider,
  addingAllProviders = false,
  onRetry,
  onRemove,
  onErrorList,
  onAddProvider,
  onAddAllProviders,
}: Props) {
  const [expandedSections, setExpandedSections] = useState<Partial<Record<FileGroupKey, boolean>>>({});
  const [expandedZips, setExpandedZips] = useState<Record<string, boolean>>({});

  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No files yet.</p>;

  const { sections, practiceMismatchCount } = organizeUploadedFiles(rows);
  const detectedProviders = collectDetectedProviders(rows);
  const validDetectedCount = detectedProviders.filter((p) => p.validNpi).length;
  const anyIssueSection = sections.some((s) => s.counts.failed > 0 || s.counts.needsAttention > 0);

  const renderRow = (
    f: FileRow,
    nested = false,
    zipChildren?: FileEntry["children"],
    childCounts?: FileEntry["childCounts"],
    rowKey?: string,
  ) => {
    const emptyTemplate = isEmptyTemplateUpload(f);
    const notUsed = f.error?.code === SUPPLEMENTAL_DISABLED_CODE;
    const errorCount = f.error?.error_count ?? f.error?.rows?.length ?? 0;
    const hasZipChildren = !!zipChildren?.length;
    const zipStateKey = rowKey ?? f.id;
    const zipOpen = !!expandedZips[zipStateKey];
    const zipBadge = hasZipChildren && childCounts ? zipMemberStatusBadge(childCounts) : null;
    const showRetry =
      !notUsed &&
      f.error?.code !== "UPLOAD_TIMEOUT" &&
      (f.status === "failed" ||
        f.status === "needs_mapping" ||
        (f.status === "uploaded" && !busyCount) ||
        (f.error?.unmatched_providers?.length ?? 0) > 0);

    return (
      <li key={zipStateKey} className={nested ? "py-2.5 pl-4" : "py-3"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 font-medium break-all">
              {hasZipChildren && (
                <button
                  type="button"
                  onClick={() => setExpandedZips((z) => ({ ...z, [zipStateKey]: !z[zipStateKey] }))}
                  aria-expanded={zipOpen}
                  aria-label={`${zipOpen ? "Collapse" : "Expand"} ${f.original_name} files`}
                  className="inline-flex items-center text-muted-foreground hover:text-foreground"
                >
                  {zipOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
              )}
              <span>{f.original_name}</span>
              {f.error?.practice_mismatch && (
                <span
                  title="Does not match your practice NPI or providers"
                  aria-label="Does not match your practice NPI or providers"
                  className="inline-flex items-center text-amber-600 dark:text-amber-400"
                >
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                </span>
              )}
              {f.parent_file_id && !nested && <Badge>ZIP member</Badge>}
              {f.source && f.source !== "upload" && (
                <Badge tone="blue">{SOURCE_LABEL[f.source] ?? "Received automatically"}</Badge>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span>
                {f.detected_type ? (REPORT_TYPE_LABEL[f.detected_type] ?? f.detected_type) : "Type not detected yet"}
                {" · "}
                {dateTime(f.created_at)}
                {f.row_count ? ` · ${num(f.row_count)} rows` : ""}
              </span>
              {hasZipChildren && childCounts && (
                <button
                  type="button"
                  onClick={() => setExpandedZips((z) => ({ ...z, [zipStateKey]: !z[zipStateKey] }))}
                  className="font-medium text-foreground underline underline-offset-2"
                >
                  {zipChildren.length} {zipChildren.length === 1 ? "file" : "files"} ({countSummary(childCounts)})
                </button>
              )}
              {(f.error?.rows?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onErrorList(f)}
                  className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-2"
                  title="Download error list"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Error list ({num(errorCount)})
                </button>
              )}
            </div>
          </div>
          <div
            className="flex flex-wrap items-center gap-2"
            data-tour="file-actions"
            data-tour-stuck={f.status === "failed" || f.status === "needs_mapping" ? "" : undefined}
          >
            {notUsed ? (
              <Badge>{SUPPLEMENTAL_DISABLED_MESSAGE}</Badge>
            ) : emptyTemplate ? (
              <Badge tone="amber">{EMPTY_TEMPLATE_MESSAGE}</Badge>
            ) : zipBadge ? (
              <Badge tone={zipBadge.tone}>{zipBadge.label}</Badge>
            ) : f.status === "needs_mapping" && !f.detected_type ? (
              <Badge>Not used in the audit</Badge>
            ) : (
              <FileStatusChip status={f.status} />
            )}
            {f.status === "needs_mapping" && !notUsed && (
              <Link to={`/app/upload/${f.id}/map`} className="text-sm font-medium underline">
                Match columns
              </Link>
            )}
            {showRetry && (
              <Button variant="ghost" className="!px-2 !py-1" disabled={rateLimited} onClick={() => onRetry(f.id)}>
                Retry
              </Button>
            )}
            {canRemove && (
              <Button
                variant="secondary"
                onClick={() => onRemove(f)}
                className="rounded p-1 text-muted-foreground hover:text-red-600"
                aria-label="Remove file"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
        {f.error?.message && !notUsed && (!emptyTemplate || f.error.message !== EMPTY_TEMPLATE_MESSAGE) && (
          <p className={`mt-1 text-sm ${f.status === "failed" ? "text-red-700 dark:text-red-400" : "text-amber-700 dark:text-amber-400"}`}>
            {f.error.message}
          </p>
        )}
        {f.error?.reason && <p className="mt-1 text-sm text-muted-foreground">{f.error.reason}</p>}
        {!!f.error?.source_overlap?.length && (
          <Alert kind="warning" title="This looks like the same data as a file you already uploaded.">
            {f.error.source_overlap.map((s) => (
              <p key={s.other} className="break-words">
                Using {s.chosen}; {s.chosen === f.original_name ? s.other : f.original_name} ignored as the same data for overlapping records.
              </p>
            ))}
          </Alert>
        )}
        {!!f.error?.replaced_by_newer?.length && (
          <Alert kind="info" title="Newer claim versions used">
            {f.error.replaced_by_newer.map((r) => (
              <p key={r.file} className="break-words">
                {num(r.count)} {r.count === 1 ? "claim" : "claims"} replaced by newer versions in {r.file}
              </p>
            ))}
          </Alert>
        )}
        {f.status === "needs_mapping" && !notUsed && (
          <div className="mt-2 text-sm break-words">
            Recognized headers: {f.error?.recognized_headers?.join(", ") || "None"}
          </div>
        )}
        {(f.error?.unmatched_providers?.length ?? 0) > 0 && (
          <div className="mt-2 rounded-md border border-border bg-muted/40 p-3 text-sm">
            <div className="font-medium text-foreground">Providers we could not match</div>
            {f.error?.unmatched_providers?.map((u) => (
              <div key={u.npi + u.name} className="mt-1 flex items-center justify-between gap-2">
                <span>
                  {u.name || "(no name)"} · NPI {u.npi || "blank"} · {u.rows} rows
                </span>
                {canAddProvider && (
                  <Button
                    variant="secondary"
                    className="!px-2 !py-1 text-xs"
                    onClick={() => onAddProvider({ ...u, fileId: f.id })}
                  >
                    Add provider
                  </Button>
                )}
              </div>
            ))}
            <p className="mt-2 text-xs text-muted-foreground">
              After adding them, the file is checked again automatically. You can also press Retry on the file.
            </p>
          </div>
        )}
        {f.error?.members && !hasZipChildren && (
          <ul className="mt-1 text-xs text-muted-foreground">
            {f.error.members
              .filter((m) => /^Skipped/.test(m.status))
              .map((m) => (
                <li key={m.name} className="break-all">
                  {m.name} — {m.status}
                </li>
              ))}
          </ul>
        )}
        {hasZipChildren && zipOpen && (
          <ul className="mt-2 divide-y divide-border/60 border-l-2 border-border">
            {zipChildren.map((c) => renderRow(c.file, true))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-4">
      {practiceMismatchCount > 0 && (
        <Alert kind="warning">
          {practiceMismatchCount} {practiceMismatchCount === 1 ? "file doesn't" : "files don't"} match your practice NPI or providers —{" "}
          <Link to="/app/onboarding?step=providers" className="font-medium underline">
            Fix provider setup
          </Link>
        </Alert>
      )}
      {detectedProviders.length > 0 && (
        <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-medium text-foreground">
                Detected providers not in your roster ({detectedProviders.length})
              </div>
              <p className="text-xs text-muted-foreground">
                Unknown rendering providers stay an audit finding unless you add them.
              </p>
            </div>
            {canAddProvider && onAddAllProviders && (
              <Button
                variant="secondary"
                className="!px-3 !py-1.5 text-xs"
                loading={addingAllProviders}
                disabled={validDetectedCount === 0 || addingAllProviders}
                onClick={() => onAddAllProviders(detectedProviders)}
              >
                Add all detected providers
              </Button>
            )}
          </div>
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
            {detectedProviders.map((p) => (
              <li key={p.npi || p.name}>
                <span className="font-medium text-foreground">{p.name || "(no name)"}</span>
                {" · NPI "}
                {p.npi || "blank"}
                {!p.validNpi && " (invalid NPI — fix manually)"}
                {" · "}
                {num(p.rows)} rows
              </li>
            ))}
          </ul>
        </div>
      )}
      {sections.map((section, idx) => {
        const defaultOpen = anyIssueSection
          ? section.counts.failed > 0 || section.counts.needsAttention > 0
          : idx === 0;
        const showAll = !!expandedSections[section.key];
        const visible = showAll ? section.entries : section.entries.slice(0, FILES_PER_SECTION);
        const hiddenCount = section.entries.length - visible.length;
        return (
          <details
            key={section.key}
            open={defaultOpen}
            className="rounded-md border border-border px-3 py-2"
          >
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 py-1 text-sm font-semibold text-foreground">
              <span>
                {section.key} ({section.counts.total})
              </span>
              <span className="flex flex-wrap items-center gap-1.5 text-xs font-normal">
                {section.counts.failed > 0 && <Badge tone="red">{section.counts.failed} failed</Badge>}
                {section.counts.needsAttention > 0 && (
                  <Badge tone="amber">{section.counts.needsAttention} needs attention</Badge>
                )}
                {section.counts.ready > 0 && <Badge tone="gray">{section.counts.ready} ready</Badge>}
              </span>
            </summary>
            <ul className="mt-2 divide-y divide-border/60">
              {visible.map((entry) =>
                renderRow(
                  entry.file,
                  false,
                  entry.children,
                  entry.childCounts,
                  `${section.key}:${entry.file.id}`,
                ),
              )}
            </ul>
            {section.entries.length > FILES_PER_SECTION && (
              <div className="mt-2 border-t border-border/60 pt-2">
                <Button
                  variant="ghost"
                  className="!px-2 !py-1 text-xs"
                  onClick={() =>
                    setExpandedSections((s) => ({ ...s, [section.key]: !s[section.key] }))
                  }
                >
                  {showAll ? "Show fewer" : `Show all (${section.entries.length} · ${hiddenCount} more)`}
                </Button>
              </div>
            )}
          </details>
        );
      })}
    </div>
  );
}
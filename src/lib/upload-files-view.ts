import type { FileRow } from "@/types";

export const EMPTY_TEMPLATE_MESSAGE = "No data rows - fill in the template first";
export const FILES_PER_SECTION = 20;

export const FILE_GROUP_ORDER = [
  "837P",
  "835",
  "A/R aging",
  "Denials",
  "Fee schedule",
  "Other",
] as const;

export type FileGroupKey = (typeof FILE_GROUP_ORDER)[number];
export type FileBucket = "failed" | "needs_attention" | "ready";

export type FileEntry = {
  file: FileRow;
  bucket: FileBucket;
  children: { file: FileRow; bucket: FileBucket }[];
  childCounts: { ready: number; needsAttention: number; failed: number };
  priority: number;
};

export type FileSection = {
  key: FileGroupKey;
  entries: FileEntry[];
  counts: { ready: number; needsAttention: number; failed: number; total: number };
};

const SPREADSHEET_TYPES = new Set([
  "charge_detail",
  "payment_detail",
  "charge_payment",
  "ar_aging",
  "denial_report",
  "fee_schedule",
  "staff_roster",
]);

const BUCKET_PRIORITY: Record<FileBucket, number> = {
  failed: 0,
  needs_attention: 1,
  ready: 2,
};

export function isEmptyTemplateUpload(
  f: Pick<FileRow, "status" | "detected_type" | "row_count" | "error">,
): boolean {
  if (f.error?.code === "TEMPLATE_EXAMPLE_ONLY") return true;
  if (f.error?.message === EMPTY_TEMPLATE_MESSAGE) return true;
  return (
    f.status === "parsed" &&
    (f.row_count ?? 0) === 0 &&
    !!f.detected_type &&
    SPREADSHEET_TYPES.has(f.detected_type)
  );
}

export function fileBucket(f: FileRow): FileBucket {
  if (f.status === "failed" || isEmptyTemplateUpload(f)) return "failed";
  if (
    f.status === "needs_mapping" ||
    f.status === "uploaded" ||
    f.status === "quarantined" ||
    f.status === "parsing" ||
    !!f.error?.practice_mismatch ||
    (f.error?.rows?.length ?? 0) > 0 ||
    (f.error?.unmatched_providers?.length ?? 0) > 0 ||
    (f.error?.source_overlap?.length ?? 0) > 0
  ) {
    return "needs_attention";
  }
  return "ready";
}

export function fileTypeGroup(detectedType: string | null | undefined): FileGroupKey {
  switch (detectedType) {
    case "837P":
    case "charge_detail":
    case "charge_payment":
      return "837P";
    case "835":
    case "payment_detail":
      return "835";
    case "ar_aging":
      return "A/R aging";
    case "denial_report":
      return "Denials";
    case "fee_schedule":
      return "Fee schedule";
    default:
      return "Other";
  }
}

function compareByPriorityThenNewest(
  a: { priority: number; createdAt: string },
  b: { priority: number; createdAt: string },
): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  return b.createdAt.localeCompare(a.createdAt);
}

export function organizeUploadedFiles(rows: FileRow[]): {
  sections: FileSection[];
  practiceMismatchCount: number;
} {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const childrenByParent = new Map<string, FileRow[]>();
  const topLevel: FileRow[] = [];
  let practiceMismatchCount = 0;

  for (const r of rows) {
    if (r.error?.practice_mismatch) practiceMismatchCount += 1;
    if (r.parent_file_id && byId.has(r.parent_file_id)) {
      const list = childrenByParent.get(r.parent_file_id) ?? [];
      list.push(r);
      childrenByParent.set(r.parent_file_id, list);
    } else {
      topLevel.push(r);
    }
  }

  const grouped = new Map<FileGroupKey, FileEntry[]>(FILE_GROUP_ORDER.map((k) => [k, []]));

  for (const file of topLevel) {
    const rawChildren = childrenByParent.get(file.id) ?? [];
    const children = rawChildren
      .map((child) => ({ file: child, bucket: fileBucket(child) }))
      .sort((a, b) =>
        compareByPriorityThenNewest(
          { priority: BUCKET_PRIORITY[a.bucket], createdAt: a.file.created_at },
          { priority: BUCKET_PRIORITY[b.bucket], createdAt: b.file.created_at },
        ),
      );

    const childCounts = { ready: 0, needsAttention: 0, failed: 0 };
    for (const c of children) {
      if (c.bucket === "failed") childCounts.failed += 1;
      else if (c.bucket === "needs_attention") childCounts.needsAttention += 1;
      else childCounts.ready += 1;
    }

    const ownBucket = fileBucket(file);
    const priority = children.reduce(
      (min, c) => Math.min(min, BUCKET_PRIORITY[c.bucket]),
      BUCKET_PRIORITY[ownBucket],
    );

    let group = fileTypeGroup(file.detected_type);
    if (file.detected_type === "zip" && children.length > 0) {
      const childGroups = new Set(children.map((c) => fileTypeGroup(c.file.detected_type)));
      if (childGroups.size === 1) {
        const only = [...childGroups][0];
        if (only) group = only;
      }
    }

    grouped.get(group)!.push({ file, bucket: ownBucket, children, childCounts, priority });
  }

  const sections: FileSection[] = [];
  for (const key of FILE_GROUP_ORDER) {
    const entries = grouped.get(key) ?? [];
    if (!entries.length) continue;
    entries.sort((a, b) =>
      compareByPriorityThenNewest(
        { priority: a.priority, createdAt: a.file.created_at },
        { priority: b.priority, createdAt: b.file.created_at },
      ),
    );
    const counts = { ready: 0, needsAttention: 0, failed: 0, total: 0 };
    for (const entry of entries) {
      if (entry.children.length > 0) {
        counts.ready += entry.childCounts.ready;
        counts.needsAttention += entry.childCounts.needsAttention;
        counts.failed += entry.childCounts.failed;
        counts.total += entry.children.length;
      } else {
        if (entry.bucket === "failed") counts.failed += 1;
        else if (entry.bucket === "needs_attention") counts.needsAttention += 1;
        else counts.ready += 1;
        counts.total += 1;
      }
    }
    sections.push({ key, entries, counts });
  }

  return { sections, practiceMismatchCount };
}
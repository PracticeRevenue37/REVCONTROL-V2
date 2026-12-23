import { useState } from "react";
import { reportWording } from "@/lib/report-wording";
import type { Finding } from "@/types";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import {
  Alert,
  Badge,
  Button,
  Field,
  Input,
  Modal,
  Select,
  SeverityBadge,
  Textarea,
} from "@/components/ui";
import { date, usd } from "@/lib/format";
import { Section } from "./common";
import { EducationLog } from "./EducationLog";
import { FeatureGate } from "@/components/product/FeatureGate";
import { documentationGapLabel, isDocumentationGap } from "@/lib/documentation-report";

type Item = {
  id: string;
  title: string;
  owner: string | null;
  type: string;
  due_date: string | null;
  status: string;
  notes: string | null;
  finding_id: string | null;
  completed_at: string | null;
};
export type ActionDraft = Partial<Item>;
const TYPES: [string, string][] = [
  ["education", "Provider education"],
  ["template_fix", "Template fix"],
  ["workflow_fix", "Workflow fix"],
  ["ehr_setting", "EHR / PM setting"],
];
const STATUS: [string, string][] = [
  ["open", "Open"],
  ["in_progress", "In progress"],
  ["done", "Done"],
];

/** Prioritized findings with fix recommendations + tracked action items (PRD 11.2, 19.1). */
export function ActionPlan({
  runId,
  top,
  readOnly,
  draft,
  setDraft,
}: {
  runId?: string;
  top: Finding[];
  readOnly?: boolean;
  draft: Partial<Item> | null;
  setDraft: (d: Partial<Item> | null) => void;
}) {
  const items = useAsync(async () => {
    if (!runId) return [] as Item[];
    const { data, error } = await supabase
      .from("action_items")
      .select("*")
      .eq("run_id", runId)
      .order("created_at");
    if (error) throw error;
    return data as Item[];
  }, [runId]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async (it: Partial<Item>) => {
    setSaving(true);
    setErr(null);
    try {
      await rpc("save_action_item", {
        p_id: it.id ?? null,
        p_run: runId,
        p_finding: it.finding_id ?? null,
        p_title: it.title ?? null,
        p_type: it.type ?? "template_fix",
        p_owner: it.owner ?? null,
        p_due: it.due_date || null,
        p_status: it.status ?? "open",
        p_notes: it.notes ?? null,
      });
      setDraft(null);
      items.reload(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  const list = items.data ?? [];
  return (
    <div>
      <Section
        title="Action plan"
        subtitle="Top 10 findings by priority, each with a recommended fix"
      >
        <ol className="divide-y divide-slate-100 rounded-md border border-slate-200">
          {top.map((f, i) => (
            <li
              key={f.id}
              className="report-section flex flex-wrap items-start justify-between gap-3 px-4 py-3"
            >
              <div className="flex gap-3">
                <span className="font-semibold text-slate-400">{i + 1}</span>
                <div>
                  <div className="font-medium">{reportWording(f.title)}</div>
                  <div className="text-sm text-brand-800">{reportWording(f.fix ?? "")}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isDocumentationGap(f) ? (
                  <strong className="text-slate-700">{documentationGapLabel(f.dollar_impact)}</strong>
                ) : (
                  <>
                    <SeverityBadge severity={f.severity} />
                    {Number(f.dollar_impact) > 0 && (
                      <strong className="text-brand-800">{usd(f.dollar_impact)}</strong>
                    )}
                  </>
                )}
                {!readOnly && runId && (
                  <Button
                    variant="ghost"
                    className="no-print !px-2 !py-1 text-xs"
                    onClick={() =>
                      setDraft({
                        finding_id: f.id,
                        title: f.fix ?? f.title,
                        type: f.engine === "chart_review" ? "education" : "template_fix",
                        status: "open",
                      })
                    }
                  >
                    Track
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Section>
      {runId && (
        <Section title="Tracked items">
          {!readOnly && (
            <div className="no-print mb-3">
              <Button
                variant="secondary"
                onClick={() => setDraft({ type: "workflow_fix", status: "open", title: "" })}
              >
                Add item
              </Button>
            </div>
          )}
          <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
            {list.map((it) => (
              <div
                key={it.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <div className="font-medium">{it.title}</div>
                  <div className="text-xs text-slate-500">
                    {TYPES.find((t) => t[0] === it.type)?.[1]} · owner {it.owner ?? "-"} · due{" "}
                    {date(it.due_date)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      it.status === "done" ? "green" : it.status === "in_progress" ? "blue" : "gray"
                    }
                  >
                    {STATUS.find((s) => s[0] === it.status)?.[1]}
                  </Badge>
                  {!readOnly && (
                    <Button
                      variant="ghost"
                      className="no-print !px-2 !py-1 text-xs"
                      onClick={() => setDraft(it)}
                    >
                      Edit
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {list.length === 0 && (
              <div className="px-4 py-4 text-sm text-slate-500">No tracked items yet.</div>
            )}
          </div>
        </Section>
      )}
      {runId && <FeatureGate flag="education_log"><EducationLog runId={runId} readOnly={readOnly ?? false} /></FeatureGate>}
      <Modal
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? "Edit action item" : "New action item"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button loading={saving} onClick={() => draft && save(draft)}>
              Save
            </Button>
          </>
        }
      >
        {draft && (
          <div className="space-y-3">
            {err && <Alert kind="error">{err}</Alert>}
            <Field label="What needs to be done" required>
              <Textarea
                rows={2}
                value={draft.title ?? ""}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Type">
                <Select
                  value={draft.type ?? "template_fix"}
                  onChange={(e) => setDraft({ ...draft, type: e.target.value })}
                  options={TYPES}
                />
              </Field>
              <Field label="Status">
                <Select
                  value={draft.status ?? "open"}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value })}
                  options={STATUS}
                />
              </Field>
              <Field label="Owner">
                <Input
                  value={draft.owner ?? ""}
                  onChange={(e) => setDraft({ ...draft, owner: e.target.value })}
                />
              </Field>
              <Field label="Due date">
                <Input
                  type="date"
                  value={draft.due_date ?? ""}
                  onChange={(e) => setDraft({ ...draft, due_date: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Notes">
              <Textarea
                rows={2}
                value={draft.notes ?? ""}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

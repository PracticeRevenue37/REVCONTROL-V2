import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "@/lib/router-compat";
import { errorText, invoke, rpc } from "@/lib/api";
import { loadQaRpc } from "@/lib/qa-read";
import { useAsync } from "@/lib/hooks";
import { date, usdCents } from "@/lib/format";
import {
  Alert,
  Badge,
  Button,
  Empty,
  Field,
  Input,
  Loadable,
  Modal,
  Select,
  SeverityBadge,
  Textarea,
} from "@/components/ui";
import { noteSegments, verifiedSpans, reasonRequired } from "@/lib/qa-quality";
import { useQaTimer } from "@/lib/use-qa-timer";
import type { chartOutputSchema } from "@/lib/ai-output";
import type { QueueRow } from "./QaQueue";

type F = {
  id: string;
  category: string;
  title: string;
  detail: string | null;
  direction: string;
  severity: string;
  dollar_impact: number;
  status: string;
  evidence: {
    supported?: string;
    variance?: string;
    confidence?: number;
    needs_human_attention?: boolean;
    evidence_found?: boolean;
    second_review_pending?: boolean;
    spans?: unknown;
  };
  decisions: {
    decision: string;
    reason: string | null;
    coder: string;
    second: boolean;
    at: string;
  }[];
};
type Enc = {
  encounter: {
    id: string;
    run_id: string;
    org: string;
    provider: string;
    specialty: string;
    dos: string;
    pos: string;
    payer_type: string;
    note_status: string;
    review_status: string;
    stratum: string;
  };
  billed_lines: {
    cpt: string;
    modifiers: string[];
    units: number;
    icd10: string[];
    charge: number;
    paid: number | null;
  }[];
  ai: {
    model: string;
    valid: boolean;
    result: Partial<import("zod").infer<typeof chartOutputSchema>> & { error?: string };
    prompt_version: number;
  } | null;
  findings: F[];
};

/** Split view: note with highlighted evidence on the left, billed vs AI codes and findings on the right (PRD 12.3).
 *  Keyboard: j / k = next / previous finding, a = accept, e = edit, r = reject, c = complete encounter. */
export default function QaReview() {
  const { encounterId } = useParams();
  const nav = useNavigate();
  const timer = useQaTimer(encounterId);
  const [busy, setBusy] = useState(false);
  const enc = useAsync(
    () => loadQaRpc<Enc | null>("qa_encounter", null, { p_encounter: encounterId }),
    [encounterId],
  );
  const note = useAsync(
    () =>
      invoke<{ text: string | null; evidence: Record<string, unknown> }>("chart-review", {
        action: "get_note",
        encounter_id: encounterId,
      }),
    [encounterId],
  );
  const [sel, setSel] = useState(0);
  const [modal, setModal] = useState<{ kind: "edit" | "reject" | "add"; f?: F } | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "error" | "success" | "info"; text: string } | null>(null);

  const findings = enc.data?.findings ?? [];
  const current = findings[sel];
  const decide = useCallback(
    async (
      f: F,
      decision: "accept" | "edit" | "reject",
      edited?: Record<string, unknown>,
      reason?: string,
    ) => {
      if (busy || !reasonRequired(decision, reason ?? "")) {
        setMsg({ kind: "error", text: "A reason is required for Edit and Reject." });
        return;
      }
      setBusy(true);
      setMsg(null);
      try {
        const r = await rpc<string>("qa_record_decision", {
          p_rejection_category: form.rejection_category ?? "other",
          p_finding: f.id,
          p_decision: decision,
          p_edited: edited ?? null,
          p_reason: reason ?? null,
        });
        if (r === "second_review_needed")
          setMsg({
            kind: "info",
            text: "Recorded. This finding needs a second coder (or admin) sign-off.",
          });
        setModal(null);
        await enc.reload(true);
        setSel(
          findings.findIndex((x, i) => i > sel && x.status === "open") >= 0
            ? findings.findIndex((x, i) => i > sel && x.status === "open")
            : sel,
        );
      } catch (e) {
        setMsg({ kind: "error", text: errorText(e) });
      } finally {
        setBusy(false);
      }
    },
    [enc, busy, form.rejection_category, findings, sel],
  );
  const complete = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await rpc<string>("qa_complete_encounter", { p_encounter: encounterId });
      await timer.flush(true);
      if (r === "run_scoring" && enc.data)
        await invoke("audit-action", {
          action: "tier2_publish",
          run_id: enc.data.encounter.run_id,
        });
      const next = (await loadQaRpc<QueueRow[]>("qa_coder_queue", [])).find(
        (q) => q.encounter_id !== encounterId,
      );
      nav(next ? `/admin/qa/${next.encounter_id}` : "/admin/qa");
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }, [encounterId, enc.data, nav, busy, timer]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        busy ||
        modal ||
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target as HTMLElement).closest(
          "input,textarea,select,[contenteditable=true],[role=combobox]",
        )
      )
        return;
      const key = e.key.toLowerCase();
      if (["j", "k", "a", "e", "r", "n", "c"].includes(key)) e.preventDefault();
      if (key === "j") setSel((s) => Math.min(s + 1, findings.length - 1));
      if (key === "k") setSel((s) => Math.max(s - 1, 0));
      if (key === "a" && current?.status === "open") decide(current, "accept");
      if (key === "e" && current?.status === "open") {
        setForm({
          supported: current.evidence?.supported ?? "",
          variance: current.evidence?.variance ?? "",
          rationale: current.detail ?? "",
        });
        setModal({ kind: "edit", f: current });
      }
      if (key === "r" && current?.status === "open") {
        setForm({});
        setModal({ kind: "reject", f: current });
      }
      if (key === "n" || key === "c") complete();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [findings.length, current, modal, decide, complete]);

  const spans = useMemo(
    () => verifiedSpans(note.data?.text ?? "", current ? note.data?.evidence?.[current.id] : []),
    [note.data, current],
  );
  const highlighted = useMemo(() => noteSegments(note.data?.text ?? "", spans), [note.data, spans]);
  useEffect(() => {
    setSel(0);
    setMsg(null);
  }, [encounterId]);

  return (
    <Loadable state={enc}>
      {(d) =>
        !d ? (
          <Empty title="No encounter data">
            <p className="mb-3">This encounter is not available for QA review.</p>
            <Button variant="secondary" onClick={() => nav("/admin/qa")}>
              Back to QA queue
            </Button>
          </Empty>
        ) : (
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl">
                {d.encounter.org} · {d.encounter.provider} · {date(d.encounter.dos)}
              </h1>
              <div className="text-sm text-slate-500">
                POS {d.encounter.pos} · {d.encounter.payer_type} · {d.encounter.stratum}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setForm({ direction: "undercode" });
                  setModal({ kind: "add" });
                }}
              >
                Add finding
              </Button>
              <Button disabled={busy} onClick={complete}>
                Next encounter
              </Button>
            </div>
          </div>
          {msg && (
            <div className="mb-3">
              <Alert kind={msg.kind}>{msg.text}</Alert>
            </div>
          )}
          {timer.error && <Alert kind="warning">{timer.error}</Alert>}
          <div className="grid gap-4 lg:grid-cols-2">
            <div
              data-tour="qa-note"
              className="max-h-[75vh] overflow-y-auto rounded-md border border-border bg-card p-4 font-mono text-sm whitespace-pre-wrap"
            >
              {d.encounter.note_status === "unavailable" ? (
                <Alert kind="warning">The practice marked this note as unavailable.</Alert>
              ) : note.loading ? (
                "Loading note..."
              ) : note.error ? (
                <Alert kind="error">{note.error}</Alert>
              ) : (
                highlighted.map((part, i) =>
                  part.highlight ? (
                    <mark key={i}>{part.text}</mark>
                  ) : (
                    <span key={i}>{part.text}</span>
                  ),
                )
              )}
            </div>
            <div className="max-h-[75vh] space-y-4 overflow-y-auto">
              <div className="rounded-md border border-border bg-card p-4 text-sm">
                <div className="mb-2 font-medium">Billed vs AI-supported</div>
                <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th>Billed</th>
                      <th>Units</th>
                      <th>Dx</th>
                      <th>AI supported</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.billed_lines.map((l, i) => {
                      const ai = d.ai?.result;
                      const sup = l.cpt.startsWith("992")
                        ? ai?.em_review?.supported_code
                        : ai?.procedure_review?.find((p) => p.billed_cpt === l.cpt)?.supported_cpt;
                      return (
                        <tr key={i}>
                          <td>
                            {l.cpt}
                            {l.modifiers.length ? `-${l.modifiers.join(",")}` : ""}
                          </td>
                          <td>{l.units}</td>
                          <td>{l.icd10.join(", ")}</td>
                          <td
                            className={sup && sup !== l.cpt ? "font-semibold text-amber-700" : ""}
                          >
                            {sup ?? (d.ai?.valid ? l.cpt : "-")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
                <div className="mt-2 text-xs text-slate-500">
                  {d.ai
                    ? `${d.ai.model} · prompt v${d.ai.prompt_version ?? "?"} · ${d.ai.valid ? "valid JSON" : "AI failed: " + (d.ai.result?.error ?? "")}`
                    : "No AI review"}
                </div>
              </div>
              {d.findings.map((f, i) => (
                <div
                  key={f.id}
                  data-tour={i === 0 ? "qa-findings" : undefined}
                  onClick={() => setSel(i)}
                  className={`rounded-md border bg-card p-4 text-sm ${i === sel ? "border-primary ring-1 ring-primary" : "border-border"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Button variant="ghost" aria-pressed={i === sel} onClick={() => setSel(i)}>
                      {f.title}
                    </Button>
                    <div className="flex gap-1">
                      <SeverityBadge severity={f.severity} />
                      {f.evidence?.needs_human_attention && <Badge tone="amber">Attention</Badge>}
                      {f.evidence?.evidence_found === false && (
                        <Badge tone="red">Evidence not found</Badge>
                      )}
                      {f.evidence?.second_review_pending && (
                        <Badge tone="blue">Second review</Badge>
                      )}
                    </div>
                  </div>
                  <div className="mt-1 text-slate-600">{f.detail}</div>
                  <div className="mt-1 text-xs text-slate-500">
                    {f.direction} · {usdCents(f.dollar_impact)} · model confidence{" "}
                    {typeof f.evidence?.confidence === "number"
                      ? `${Math.round(f.evidence.confidence * 100)}%`
                      : "Unavailable"}
                  </div>
                  {i === sel && spans.length === 0 && (
                    <p className="text-sm text-muted-foreground">Verified evidence unavailable.</p>
                  )}
                  {f.decisions.map((q, j) => (
                    <div key={j} className="mt-1 text-xs text-slate-500">
                      {q.second ? "Second review" : "Decision"}: {q.decision} by {q.coder}
                      {q.reason ? ` - ${q.reason}` : ""}
                    </div>
                  ))}
                  {f.status === "open" ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        disabled={busy}
                        className="!py-1"
                        onClick={() => decide(f, "accept")}
                        title="Accept (A)"
                      >
                        Accept
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busy}
                        className="!py-1"
                        onClick={() => {
                          setForm({
                            supported: f.evidence?.supported ?? "",
                            variance: f.evidence?.variance ?? "",
                            rationale: f.detail ?? "",
                          });
                          setModal({ kind: "edit", f });
                        }}
                        title="Edit (E)"
                      >
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busy}
                        className="!py-1"
                        onClick={() => {
                          setForm({});
                          setModal({ kind: "reject", f });
                        }}
                        title="Reject (R)"
                      >
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <div className="mt-2">
                      <Badge tone={f.status === "qa_rejected" ? "gray" : "green"}>
                        {f.status.replace("qa_", "")}
                      </Badge>
                    </div>
                  )}
                </div>
              ))}
              {d.findings.length === 0 && (
                <Alert kind="success">
                  No findings: the documentation supports the billed codes. Complete the encounter.
                </Alert>
              )}
            </div>
          </div>
          <Modal
            open={!!modal}
            onClose={() => setModal(null)}
            title={
              modal?.kind === "edit"
                ? "Edit finding"
                : modal?.kind === "reject"
                  ? "Reject finding"
                  : "Add finding"
            }
            footer={
              <>
                <Button variant="secondary" onClick={() => setModal(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={busy || (modal?.kind !== "add" && !form.reason?.trim())}
                  hint={busy ? undefined : "Enter a reason"}
                  onClick={async () => {
                    if (modal?.kind === "reject" && modal.f)
                      return decide(modal.f, "reject", undefined, form.reason);
                    if (modal?.kind === "edit" && modal.f)
                      return decide(
                        modal.f,
                        "edit",
                        {
                          supported: form.supported || undefined,
                          variance: form.variance || undefined,
                          units: form.units ? Number(form.units) : undefined,
                          modifier: form.modifier || undefined,
                          rationale: form.rationale || undefined,
                          dollar_impact: form.dollar ? Number(form.dollar) : undefined,
                        },
                        form.reason,
                      );
                    try {
                      await rpc("qa_add_finding", {
                        p_encounter: encounterId,
                        p_category: form.category || "em_level",
                        p_title: form.title,
                        p_direction: form.direction,
                        p_dollar: Number(form.dollar || 0),
                        p_billed: form.billed || null,
                        p_supported: form.supported || null,
                        p_reason: form.reason || null,
                      });
                      setModal(null);
                      enc.reload(true);
                    } catch (e) {
                      setMsg({ kind: "error", text: errorText(e) });
                    }
                  }}
                >
                  Save
                </Button>
              </>
            }
          >
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!modal?.f || busy) return;
                if (modal.kind === "reject") void decide(modal.f, "reject", undefined, form.reason);
                if (modal.kind === "edit")
                  void decide(
                    modal.f,
                    "edit",
                    {
                      supported: form.supported || undefined,
                      variance: form.variance || undefined,
                      units: form.units ? Number(form.units) : undefined,
                      modifier: form.modifier || undefined,
                      rationale: form.rationale || undefined,
                      dollar_impact: form.dollar ? Number(form.dollar) : undefined,
                    },
                    form.reason,
                  );
              }}
            >
              {modal?.kind !== "reject" && (
                <>
                  {modal?.kind === "add" && (
                    <>
                      <Field label="Title">
                        <Input
                          value={form.title ?? ""}
                          onChange={(e) => setForm({ ...form, title: e.target.value })}
                        />
                      </Field>
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Category">
                          <Select
                            value={form.category ?? "em_level"}
                            onChange={(e) => setForm({ ...form, category: e.target.value })}
                            options={[
                              ["em_level", "E/M level"],
                              ["procedure", "Procedure"],
                              ["modifier", "Modifier"],
                              ["diagnosis", "Diagnosis"],
                              ["documentation_gap", "Documentation"],
                            ]}
                          />
                        </Field>
                        <Field label="Direction">
                          <Select
                            value={form.direction ?? "undercode"}
                            onChange={(e) => setForm({ ...form, direction: e.target.value })}
                            options={[
                              ["undercode", "Undercode"],
                              ["overcode", "Overcode"],
                              ["compliance", "Compliance"],
                              ["info", "Info"],
                            ]}
                          />
                        </Field>
                        <Field label="Billed code">
                          <Input
                            value={form.billed ?? ""}
                            onChange={(e) => setForm({ ...form, billed: e.target.value })}
                          />
                        </Field>
                      </div>
                    </>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Supported code">
                      <Input
                        value={form.supported ?? ""}
                        onChange={(e) =>
                          setForm({ ...form, supported: e.target.value.toUpperCase() })
                        }
                      />
                    </Field>
                    {modal?.kind === "edit" && (
                      <Field label="Variance">
                        <Select
                          value={form.variance ?? ""}
                          onChange={(e) => setForm({ ...form, variance: e.target.value })}
                          options={[
                            "match",
                            "overcode",
                            "undercode",
                            "unsupported",
                            "missing_code",
                          ]}
                          placeholder="(unchanged)"
                        />
                      </Field>
                    )}
                    {modal?.kind === "edit" && (
                      <Field label="Units">
                        <Input
                          value={form.units ?? ""}
                          onChange={(e) => setForm({ ...form, units: e.target.value })}
                        />
                      </Field>
                    )}
                    {modal?.kind === "edit" && (
                      <Field label="Modifier">
                        <Input
                          value={form.modifier ?? ""}
                          onChange={(e) =>
                            setForm({ ...form, modifier: e.target.value.toUpperCase() })
                          }
                        />
                      </Field>
                    )}
                    <Field label="Dollar impact (optional)">
                      <Input
                        type="number"
                        step="0.01"
                        value={form.dollar ?? ""}
                        onChange={(e) => setForm({ ...form, dollar: e.target.value })}
                      />
                    </Field>
                  </div>
                  {modal?.kind === "edit" && (
                    <Field label="Rationale">
                      <Textarea
                        rows={2}
                        value={form.rationale ?? ""}
                        onChange={(e) => setForm({ ...form, rationale: e.target.value })}
                      />
                    </Field>
                  )}
                </>
              )}
              {modal?.kind === "reject" && (
                <Field label="Rejection category">
                  <Select
                    value={form.rejection_category ?? "other"}
                    options={[
                      ["evidence_missing", "Evidence missing"],
                      ["code_selection", "Code selection"],
                      ["clinical_interpretation", "Clinical interpretation"],
                      ["modifier", "Modifier"],
                      ["documentation", "Documentation"],
                      ["other", "Other"],
                    ]}
                    onChange={(e) => setForm({ ...form, rejection_category: e.target.value })}
                  />
                </Field>
              )}
              <Field label="Reason" required={modal?.kind !== "add"}>
                <Textarea
                  autoFocus
                  required={modal?.kind !== "add"}
                  rows={2}
                  value={form.reason ?? ""}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                />
              </Field>
            </form>
          </Modal>
        </div>
      )
      }
    </Loadable>
  );
}

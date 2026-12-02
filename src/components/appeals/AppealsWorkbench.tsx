import { useMemo, useState, type ReactNode } from "react";
import { errorText, invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { downloadCsv } from "@/lib/csv";
import { date, pct, usdCents } from "@/lib/format";
import {
  APPEAL_TEMPLATE_CATEGORIES,
  deadlinePassed,
  LETTER_LABELS,
  TEMPLATES,
  type AppealSummaryBox,
  type LetterCategory,
} from "@/lib/appeals/letters";
import { recommendDenialAction, recommendVerifiedDenialAction } from "@/lib/denial-action";
import { CERTIFIED_REVIEWER_LABEL } from "@/lib/reviewer-certifications";
import { appealTotals, pastDeadlineTotal } from "@/lib/appeals/totals";
import { appealExportRow } from "@/lib/appeals/export";
import { CorrespondenceModal } from "./CorrespondenceModal";
import { appealDaysLeft, type Correspondence } from "@/lib/appeals/correspondence";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Field,
  Input,
  Loadable,
  Modal,
  Select,
  Stat,
  Textarea,
} from "@/components/ui";
import { FeatureGate } from "@/components/product/FeatureGate";
import {
  AUTHORIZATION_OPTIONS,
  isAuthorizationBasis,
  type AuthorizationBasis,
} from "@/lib/appeals/authorization";

type Row = {
  denial_id: string;
  appeal_id: string | null;
  status: string;
  letter_category: LetterCategory | null;
  payer: string;
  carc: string | null;
  rarc: string[] | null;
  category: string;
  amount: number;
  expected: number | null;
  estimate: number | null;
  rate: number;
  rate_basis: number;
  standard_estimate: number | null;
  default_rate: number;
  appeal_deadline: string | null;
  days_left: number | null;
  claim_ref: string | null;
  cpt: string;
  has_letter: boolean;
  letter_ai: boolean;
  sent_at: string | null;
  pending_at: string | null;
  closed_at: string | null;
  recovered_amount: number | null;
  attachments: { key: string; label: string; done: boolean }[];
  updated_at: string | null;
  modifiers?: string | null;
  reviewed_by_certified?: boolean;
  verified_filing_deadline?: string | null;
  verified_appeal_deadline?: string | null;
  submission_proof_verified?: boolean | null;
  signed_waiver_verified?: boolean | null;
  payer_type?: string | null;
  included_in_legacy_totals?: boolean;
};

const STATUS: Record<string, [string, "gray" | "blue" | "amber" | "green" | "red"]> = {
  not_started: ["Not started", "gray"],
  draft: ["Draft", "gray"],
  sent: ["Sent", "blue"],
  pending: ["Pending", "amber"],
  won: ["Won", "green"],
  partly_won: ["Partly won", "green"],
  lost: ["Lost", "red"],
};
const NEXT: Record<string, [string, string][]> = {
  draft: [["sent", "Mark sent"]],
  sent: [
    ["pending", "Payer acknowledged (pending)"],
    ["won", "Won"],
    ["partly_won", "Partly won"],
    ["lost", "Lost"],
  ],
  pending: [
    ["won", "Won"],
    ["partly_won", "Partly won"],
    ["lost", "Lost"],
  ],
  won: [["pending", "Reopen as pending"]],
  partly_won: [["pending", "Reopen as pending"]],
  lost: [["pending", "Reopen as pending"]],
};
const today = () => new Date().toISOString().slice(0, 10);

function download(name: string, mime: string, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Recoverable denials sorted by appeal deadline, with letters, status tracking and exports. Shared by portal and admin. */
export function AppealsWorkbench({ orgId }: { orgId: string }) {
  const q = useAsync(async () => {
    const extended = await rpc<boolean>("changes_0186_enabled", { p_org: orgId });
    return { extended, rows: await rpc<Row[]>(extended ? "appeal_workbench_0186" : "appeal_workbench", { p_org: orgId }) };
  }, [orgId]);
  const [evidence, setEvidence] = useState<Row | null>(null);
  const [filingDate, setFilingDate] = useState("");
  const [appealDate, setAppealDate] = useState("");
  const [proof, setProof] = useState("unknown");
  const [waiver, setWaiver] = useState("unknown");
  const editEvidence = (r: Row) => { setEvidence(r); setFilingDate(r.verified_filing_deadline ?? ""); setAppealDate(r.verified_appeal_deadline ?? ""); setProof(r.submission_proof_verified == null ? "unknown" : String(r.submission_proof_verified)); setWaiver(r.signed_waiver_verified == null ? "unknown" : String(r.signed_waiver_verified)); };
  const [msg, setMsg] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("open");
  const [open, setOpen] = useState<Row | null>(null);
  const [downloadIds, setDownloadIds] = useState<string[] | null>(null);
  const [writeOff, setWriteOff] = useState<Row | null>(null);
  const [authorizationRow, setAuthorizationRow] = useState<Row | null>(null);
  const [authorizationBasis, setAuthorizationBasis] = useState("");
  const [editLetter, setEditLetter] = useState<{
    appealId: string;
    claimRef: string | null;
    category: LetterCategory;
    text: string;
    summary: AppealSummaryBox | null;
    editable: boolean;
  } | null>(null);

  const openEditor = (r: Row) => {
    if (!r.appeal_id) return;
    return run(`edit:${r.appeal_id}`, async () => {
      const res = await invoke<{
        appeal_id: string;
        letter_category: LetterCategory;
        letter_text: string;
        editable: boolean;
        summary: AppealSummaryBox;
      }>("appeals", { action: "get_letter", appeal_id: r.appeal_id });
      setEditLetter({
        appealId: res.appeal_id,
        claimRef: r.claim_ref,
        category: res.letter_category,
        text: res.letter_text,
        summary: res.summary ?? null,
        editable: res.editable,
      });
    });
  };

  const saveEditedLetter = () => {
    if (!editLetter) return;
    return run(`save:${editLetter.appealId}`, async () => {
      await invoke("appeals", {
        action: "save_edit",
        appeal_id: editLetter.appealId,
        letter_category: editLetter.category,
        text: editLetter.text,
      });
      setEditLetter(null);
      return "Appeal letter updated and verified against claim data.";
    });
  };

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    setMsg(null);
    try {
      const text = await fn();
      if (text) setMsg({ kind: "success", text });
      await q.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const generate = (r: Row, basis?: AuthorizationBasis) => {
    if (r.letter_category === "authorization" && !basis) {
      setAuthorizationBasis("");
      setAuthorizationRow(r);
      return;
    }
    if (
      r.days_left !== null &&
      r.days_left < 0 &&
      !window.confirm("The filing deadline has passed. The payer may reject this appeal. Continue?")
    )
      return;
    return run(`gen:${r.denial_id}`, async () => {
      const id = r.appeal_id ?? (await rpc<string>("appeal_start", { p_denial: r.denial_id }));
      const readiness = await invoke<{ warnings: string[] }>("appeals", { action: "readiness", appeal_id: id });
      if (readiness.warnings.length && !window.confirm(`${readiness.warnings.join("\n")}\n\nYou must enter Member ID, patient date of birth and the signing provider’s individual NPI in Letter correspondence before downloading. Continue generating?`))
        return "Letter generation cancelled. No letter was generated.";
      const res = await invoke<{ ai: boolean; note: string | null }>("appeals", {
        action: "generate",
        appeal_id: id,
        use_ai: false,
        ...(basis ? { authorization_basis: basis } : {}),
      });
      return `Letter ready and checked against the claim data${res.ai ? " (wording improved by AI)" : ""}.${res.note ? ` ${res.note}` : ""}`;
    });
  };
  const downloadLetters = (ids: string[]) => setDownloadIds(ids);
  const confirmDownload = (ids: string[], correspondence: Record<string, Correspondence>) =>
    run("download", async () => {
      setDownloadIds(null);
      const f = await invoke<{ filename: string; mime: string; base64: string }>("appeals", {
        action: "download",
        appeal_ids: ids,
        correspondence,
      });
      download(f.filename, f.mime, f.base64);
      return ids.length > 1 ? `${ids.length} letters downloaded as one ZIP.` : "Letter downloaded.";
    });
  const exportCsv = () =>
    run("csv", async () => {
      const rows = await rpc<Record<string, unknown>[]>("appeal_status_export", { p_org: orgId });
      downloadCsv("appeal-statuses.csv", rows.map(appealExportRow), [
        "claim_ref",
        "payer",
        "carc",
        "category",
        "letter",
        "amount",
        "status",
        "appeal_deadline",
        "sent_at",
        "pending_at",
        "closed_at",
        "recovered_amount",
        "checklist_done",
      ]);
      return `Exported ${rows.length} appeals: every open appeal (including ones with no letter yet) and every closed appeal. Claim numbers show only the last 4 digits; no patient details are included.`;
    });

  return <Loadable state={q}>{({ rows }) => <Body rows={rows} />}</Loadable>;

  function Body({ rows }: { rows: Row[] }) {
    const shown = useMemo(
      () =>
        rows.filter((r) =>
          filter === "all"
            ? true
            : filter === "open"
              ? !["won", "partly_won", "lost"].includes(r.status)
              : ["won", "partly_won", "lost"].includes(r.status),
        ),
      [rows],
    );
    const cohort = rows.filter(r => r.included_in_legacy_totals !== false);
    const closed = cohort.filter((r) => ["won", "partly_won", "lost"].includes(r.status));
    const recovered = closed.reduce((s, r) => s + Number(r.recovered_amount ?? 0), 0);
    const openRows = cohort.filter((r) => !["won", "partly_won", "lost"].includes(r.status));
    const { standard: estimate, learned } = appealTotals(openRows);
    const pastDeadline = pastDeadlineTotal(openRows);
    const basis = Math.max(0, ...rows.map((r) => r.rate_basis));
    const letterIds = shown
      .filter((r) => r.appeal_id && r.has_letter && selected.has(r.appeal_id))
      .map((r) => r.appeal_id!);
    const current = open && rows.find((r) => r.denial_id === open.denial_id);
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Open appeals" value={String(cohort.length - closed.length)} />
          <Stat
            label="Due in 7 days"
            value={String(
              cohort.filter((r) => r.days_left !== null && r.days_left <= 7 && !closed.includes(r))
                .length,
            )}
          />
          <Stat
            label="Estimated recoverable (standard)"
            value={usdCents(estimate)}
            hint={
              basis
                ? `Estimate with your win rate (${basis} closed appeals): ${usdCents(learned)}. Shown here only; audit reports use the standard rate.`
                : "Estimate using the standard overturn rate, same as your audit report"
            }
          />
          <Stat label="Recovered from closed appeals" value={usdCents(recovered)} tone="money" />
        </div>
        {pastDeadline > 0 && (
          <p className="text-sm">Past deadline: {usdCents(pastDeadline)}, not counted</p>
        )}
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        {evidence && <Modal open title={`Verified evidence — ${evidence.claim_ref ?? "claim"}`} onClose={() => setEvidence(null)} footer={<><Button variant="secondary" onClick={() => setEvidence(null)}>Cancel</Button><Button loading={busy === "evidence"} onClick={() => run("evidence", async () => { await rpc("denial_set_evidence_0186", { p_denial: evidence.denial_id, p_filing_deadline: filingDate || null, p_appeal_deadline: appealDate || null, p_submission_proof: proof === "unknown" ? null : proof === "true", p_signed_waiver: waiver === "unknown" ? null : waiver === "true" }); setEvidence(null); return "Verified evidence saved."; })}>Save evidence</Button></>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Verified filing deadline"><Input type="date" value={filingDate} onChange={e => setFilingDate(e.target.value)} /></Field>
            <Field label="Verified appeal deadline"><Input type="date" value={appealDate} onChange={e => setAppealDate(e.target.value)} /></Field>
            <Field label="Verified submission proof"><Select value={proof} onChange={e => setProof(e.target.value)} options={[["unknown", "Unknown"], ["true", "Present — verified"], ["false", "Absent — verified"]]} /></Field>
            <Field label="Verified signed waiver"><Select value={waiver} onChange={e => setWaiver(e.target.value)} options={[["unknown", "Unknown"], ["true", "Present — verified"], ["false", "Absent — verified"]]} /></Field>
          </div>
        </Modal>}
        {downloadIds && (
          <CorrespondenceModal
            orgId={orgId}
            letters={downloadIds.flatMap((id) => {
              const row = rows.find((r) => r.appeal_id === id);
              return row ? [{ id, payer: row.payer }] : [];
            })}
            onClose={() => setDownloadIds(null)}
            onDownload={(details) => confirmDownload(downloadIds, details)}
          />
        )}
        {authorizationRow && (
          <Modal
            open
            title="Authorization statement"
            onClose={() => setAuthorizationRow(null)}
            footer={
              <>
                <Button variant="secondary" onClick={() => setAuthorizationRow(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={!isAuthorizationBasis(authorizationBasis)}
                  onClick={() => {
                    if (!isAuthorizationBasis(authorizationBasis)) return;
                    const row = authorizationRow;
                    setAuthorizationRow(null);
                    generate(row, authorizationBasis);
                  }}
                >
                  Generate letter
                </Button>
              </>
            }
          >
            <Field label="Which statement can your practice confirm?">
              <Select
                value={authorizationBasis}
                onChange={(e) => setAuthorizationBasis(e.target.value)}
                options={AUTHORIZATION_OPTIONS.map(([value, label]) => [value, label])}
              />
            </Field>
            <p className="mt-3 text-sm">
              Choose authorization obtained only if you have the authorization record. Choose urgent
              service only if urgency is confirmed and a retro-authorization request accompanies the
              appeal. Otherwise choose Neither confirmed.
            </p>
          </Modal>
        )}
        <Card
          title={q.data?.extended ? "Denied claims" : "Recoverable denials"}
          subtitle="Soonest appeal deadline first. Claim numbers are masked here; patient details appear only inside the letter PDF."
          actions={
            <div className="flex flex-wrap gap-2">
              <Select
                aria-label="Show"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                options={[
                  ["open", "Open"],
                  ["closed", "Closed"],
                  ["all", "All"],
                ]}
              />
              <Button
                variant="secondary"
                loading={busy === "download"}
                disabled={!letterIds.length}
                hint="Tick letters to download"
                onClick={() => downloadLetters(letterIds)}
              >
                Download selected ({letterIds.length})
              </Button>
              <Button variant="secondary" loading={busy === "csv"} onClick={exportCsv}>
                Export CSV
              </Button>
            </div>
          }
        >
          <div className="mb-3">
            <Checkbox
              label="AI wording unavailable for payer letters — confirmed standard templates only"
              checked={false}
              disabled
            />
          </div>
          {shown.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No appeals in this view.
            </p>
          ) : (
            <>
              <div className="hidden xl:block">
                <div className="ui-table-scroll overflow-x-auto">
                  <table className="ui-table min-w-full">
                    <thead>
                      <tr>
                        <th className="th">
                          <span className="sr-only">Select</span>
                        </th>
                        <th className="th">Deadline</th>
                        <th className="th">Payer</th>
                        <th className="th">CARC / RARC</th>
                        <th className="th">Category</th>
                        <th className="th">Recommended action</th>
                        <th className="th text-right">Amount</th>
                        <th className="th text-right">Estimate</th>
                        <th className="th">Status</th>
                        <th className="th">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((r) => {
                        const [label, tone] = STATUS[r.status] ?? [r.status, "gray"];
                        const rec = q.data?.extended ? recommendVerifiedDenialAction(r) : recommendDenialAction(r);
                        return (
                          <tr key={r.denial_id}>
                            <td className="td">
                              {r.appeal_id && r.has_letter && (
                                <input
                                  type="checkbox"
                                  aria-label={`Select letter for claim ${r.claim_ref ?? ""}`}
                                  checked={selected.has(r.appeal_id)}
                                  onChange={(e) => {
                                    const s = new Set(selected);
                                    if (e.target.checked) s.add(r.appeal_id!);
                                    else s.delete(r.appeal_id!);
                                    setSelected(s);
                                  }}
                                />
                              )}
                            </td>
                            <td className="td">
                              {r.appeal_deadline ? (
                                <>
                                  {date(r.appeal_deadline)}
                                  <div className="text-xs">
                                    {r.days_left !== null && r.days_left < 0 ? (
                                      <Badge tone="red">Deadline passed</Badge>
                                    ) : (
                                      appealDaysLeft(r.days_left)
                                    )}
                                  </div>
                                </>
                              ) : (
                                "Not stated"
                              )}
                            </td>
                            <td className="td">
                              {r.payer}
                              <div className="text-xs">
                                Claim {r.claim_ref ?? "-"} · {r.cpt}
                              </div>
                            </td>
                            <td className="td">
                              {r.carc ?? "-"}
                              {r.rarc?.length ? ` / ${r.rarc.join(", ")}` : ""}
                            </td>
                            <td className="td">
                              {r.category === "eligibility" ? (
                                <>
                                  Eligibility / coverage
                                  <div className="text-xs">
                                    Verify coverage and bill the correct payer. No appeal letter.
                                  </div>
                                </>
                              ) : r.letter_category ? (
                                LETTER_LABELS[r.letter_category]
                              ) : (
                                r.category.replace(/_/g, " ")
                              )}
                            </td>
                            <td className="td">
                              <Badge tone={rec.tone}>{rec.action}</Badge>
                              <div className="mt-1 text-xs text-ink-muted">{rec.reason}</div>
                            </td>
                            <td className="td text-right">{usdCents(r.amount)}</td>
                            <td className="td text-right">
                              {r.standard_estimate === null ? (
                                <span title="Timely filing denials are not counted as recoverable">
                                  -
                                </span>
                              ) : (
                                <>
                                  {usdCents(r.standard_estimate)}
                                  <div className="text-xs">
                                    {pct(r.default_rate * 100, 0)} standard rate
                                  </div>
                                  {r.expected !== null && (
                                    <div className="text-xs">
                                      Expected payment {usdCents(r.expected)} ×{" "}
                                      {pct(r.default_rate * 100, 0)} = Estimate{" "}
                                      {usdCents(r.standard_estimate)}
                                    </div>
                                  )}
                                  {r.rate_basis > 0 && r.estimate !== null && (
                                    <div className="text-xs">
                                      Your win rate: {pct(r.rate * 100, 0)} ({r.rate_basis} closed
                                      appeals) → estimate {usdCents(r.estimate)}
                                    </div>
                                  )}
                                </>
                              )}
                            </td>
                            <td className="td">
                              <Badge tone={tone}>{label}</Badge>
                              {q.data?.extended === true && r.reviewed_by_certified === true && (
                                <div className="mt-1">
                                  <Badge tone="green">{CERTIFIED_REVIEWER_LABEL}</Badge>
                                </div>
                              )}
                              {r.recovered_amount !== null &&
                                ["won", "partly_won", "lost"].includes(r.status) && (
                                  <div className="text-xs">
                                    {usdCents(r.recovered_amount)} recovered
                                  </div>
                                )}
                            </td>
                            <td className="td">
                              {deadlinePassed(r.appeal_deadline) && (
                                <p className="mb-2 text-sm">
                                  Deadline passed. Add a good-cause explanation if the payer accepts
                                  late appeals.
                                </p>
                              )}
                              <div className="flex flex-wrap gap-2">
                                {q.data?.extended && <Button variant="secondary" onClick={() => editEvidence(r)}>Verify evidence</Button>}
                                {q.data?.extended && r.has_letter && r.appeal_id && <Button variant="secondary" onClick={() => run(`review:${r.appeal_id}`, async () => { await rpc("appeal_review_0186", { p_appeal: r.appeal_id }); return "Letter review recorded."; })}>Review letter</Button>}
                                {r.category !== "eligibility" &&
                                  (r.status === "not_started" || r.status === "draft") && (
                                    <Button
                                      variant="secondary"
                                      loading={busy === `gen:${r.denial_id}`}
                                      onClick={() => generate(r)}
                                    >
                                      {r.has_letter ? "Regenerate" : "Generate letter"}
                                    </Button>
                                  )}
                                {r.has_letter && r.appeal_id && (
                                  <>
                                    {r.status === "draft" && (
                                      <Button
                                        variant="secondary"
                                        loading={busy === `edit:${r.appeal_id}`}
                                        onClick={() => openEditor(r)}
                                      >
                                        Edit letter
                                      </Button>
                                    )}
                                  <Button
                                    variant="secondary"
                                    onClick={() => downloadLetters([r.appeal_id!])}
                                  >
                                    PDF
                                  </Button>
                                  </>
                                )}
                                {r.appeal_id && (
                                  <Button variant="ghost" onClick={() => setOpen(r)}>
                                    Track
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="grid gap-3 xl:hidden">
                {shown.map((r) => (
                  <RowCard
                    key={r.denial_id}
                    r={r}
                    busy={busy}
                    selected={selected}
                    onSelect={(id, on) => {
                      const s = new Set(selected);
                      if (on) s.add(id);
                      else s.delete(id);
                      setSelected(s);
                    }}
                    onGenerate={generate}
                    onDownload={downloadLetters}
                    onTrack={setOpen}
                  />
                ))}
              </div>
            </>
          )}
        </Card>
        {current && current.appeal_id && <TrackModal row={current} onClose={() => setOpen(null)} />}
        {editLetter && (
          <Modal
            open
            wide
            onClose={() => setEditLetter(null)}
            title={`Edit appeal letter${editLetter.claimRef ? ` — Claim ${editLetter.claimRef}` : ""}`}
            footer={
              <>
                <Button variant="secondary" onClick={() => setEditLetter(null)}>
                  Cancel
                </Button>
                <Button
                  loading={busy === `save:${editLetter.appealId}`}
                  disabled={!editLetter.editable || !editLetter.text.trim()}
                  onClick={saveEditedLetter}
                >
                  Save letter
                </Button>
              </>
            }
          >
            <div className="space-y-4">
              {editLetter.summary && (
                <div className="rounded-md border border-line bg-slate-50 p-3 text-sm">
                  <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Page 1 summary box (included automatically in PDF)
                  </div>
                  <dl className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-ink-muted">Claim ID</dt>
                      <dd className="font-medium">{editLetter.summary.claimId}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-muted">Date of service</dt>
                      <dd className="font-medium">{editLetter.summary.dos}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-muted">Payer</dt>
                      <dd className="font-medium">{editLetter.summary.payer}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-muted">Denied amount</dt>
                      <dd className="font-medium">{editLetter.summary.deniedAmount}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-ink-muted">Denial code &amp; reason</dt>
                      <dd className="font-medium">{editLetter.summary.denialCodeReason}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-ink-muted">Summary argument</dt>
                      <dd>{editLetter.summary.argument}</dd>
                    </div>
                  </dl>
                </div>
              )}
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[220px] flex-1">
                  <Field label="Template by denial type">
                    <Select
                      aria-label="Template by denial type"
                      value={editLetter.category}
                      disabled={!editLetter.editable}
                      onChange={(e) =>
                        setEditLetter({ ...editLetter, category: e.target.value as LetterCategory })
                      }
                      options={APPEAL_TEMPLATE_CATEGORIES.map((k) => [k, LETTER_LABELS[k]])}
                    />
                  </Field>
                </div>
                <Button
                  variant="secondary"
                  disabled={!editLetter.editable}
                  onClick={() =>
                    setEditLetter({ ...editLetter, text: TEMPLATES[editLetter.category] })
                  }
                >
                  Load template
                </Button>
              </div>
              <Field
                label="Letter wording (editable before sending)"
                hint="Keep {{PLACEHOLDERS}} intact — claim amounts, dates, codes and patient details are inserted automatically and verified."
              >
                <Textarea
                  rows={12}
                  disabled={!editLetter.editable}
                  value={editLetter.text}
                  onChange={(e) => setEditLetter({ ...editLetter, text: e.target.value })}
                />
              </Field>
            </div>
          </Modal>
        )}
        {writeOff && (
          <Modal
            open
            onClose={() => setWriteOff(null)}
            title="Write off the Recovery line?"
            footer={
              <>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setWriteOff(null);
                    setMsg({
                      kind: "info",
                      text: "Appeal marked Lost. The Recovery line was left unchanged.",
                    });
                  }}
                >
                  Keep it open
                </Button>
                <Button
                  loading={busy === "writeoff"}
                  onClick={() =>
                    run("writeoff", async () => {
                      const n = await rpc<number>("appeal_write_off_recovery", {
                        p_appeal: writeOff.appeal_id,
                      });
                      setWriteOff(null);
                      return `Appeal marked Lost. ${n} Recovery line${n === 1 ? "" : "s"} written off.`;
                    })
                  }
                >
                  Write off
                </Button>
              </>
            }
          >
            <p className="text-sm">
              The appeal for claim {writeOff.claim_ref ?? ""} was lost. Mark the matching Recovery
              line as Written off? You can reopen it later from Recovery.
            </p>
          </Modal>
        )}
      </div>
    );
  }

  function RowCard({
    r,
    busy,
    selected,
    onSelect,
    onGenerate,
    onDownload,
    onTrack,
  }: {
    r: Row;
    busy: string | null;
    selected: Set<string>;
    onSelect: (id: string, on: boolean) => void;
    onGenerate: (r: Row) => void;
    onDownload: (ids: string[]) => void;
    onTrack: (r: Row) => void;
  }) {
    const [label, tone] = STATUS[r.status] ?? [r.status, "gray"];
    const rec = q.data?.extended ? recommendVerifiedDenialAction(r) : recommendDenialAction(r);
    const facts: [string, ReactNode][] = [
      [
        "Payer",
        <>
          {r.payer}
          <div className="text-xs">
            Claim {r.claim_ref ?? "-"} · {r.cpt}
          </div>
        </>,
      ],
      [
        "Denial reason",
        <>
          {r.carc ?? "-"}
          {r.rarc?.length ? ` / ${r.rarc.join(", ")}` : ""}
        </>,
      ],
      [
        "Category",
        r.category === "eligibility"
          ? "Eligibility / coverage"
          : r.letter_category
            ? LETTER_LABELS[r.letter_category]
            : r.category.replace(/_/g, " "),
      ],
      [
        "Recommended action",
        <>
          <Badge tone={rec.tone}>{rec.action}</Badge>
          <div className="mt-1 text-xs text-ink-muted">{rec.reason}</div>
        </>,
      ],
      ["Amount", usdCents(r.amount)],
      [
        "Estimate",
        r.standard_estimate === null ? (
          <span title="Timely filing denials are not counted as recoverable">-</span>
        ) : (
          <>
            {usdCents(r.standard_estimate)}
            <div className="text-xs">
              {pct(r.default_rate * 100, 0)} standard rate
              {r.rate_basis > 0 && r.estimate !== null
                ? ` · your win rate: ${pct(r.rate * 100, 0)} (${r.rate_basis})`
                : ""}
            </div>
          </>
        ),
      ],
    ];
    return (
      <Card className="p-4 text-sm">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <Badge tone={tone}>{label}</Badge>
            {q.data?.extended === true && r.reviewed_by_certified === true && <Badge tone="green">{CERTIFIED_REVIEWER_LABEL}</Badge>}
            <div className="mt-1 font-medium">
              {r.appeal_deadline ? (
                <>
                  {date(r.appeal_deadline)}
                  <span className="font-normal">
                    {" "}
                    ·{" "}
                    {r.days_left !== null && r.days_left < 0 ? (
                      <Badge tone="red">Deadline passed</Badge>
                    ) : (
                      appealDaysLeft(r.days_left)
                    )}
                  </span>
                </>
              ) : (
                "Deadline not stated"
              )}
            </div>
          </div>
          {r.appeal_id && r.has_letter && (
            <input
              type="checkbox"
              aria-label={`Select letter for claim ${r.claim_ref ?? ""}`}
              checked={selected.has(r.appeal_id)}
              onChange={(e) => onSelect(r.appeal_id!, e.target.checked)}
            />
          )}
        </div>
        <dl className="mt-3 space-y-1.5">
          {facts.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
              <dt className="shrink-0 text-xs text-muted-foreground">{k}</dt>
              <dd className="min-w-0 text-right">{v}</dd>
            </div>
          ))}
        </dl>
        {r.recovered_amount !== null && ["won", "partly_won", "lost"].includes(r.status) && (
          <div className="mt-2 text-xs">{usdCents(r.recovered_amount)} recovered</div>
        )}
        {deadlinePassed(r.appeal_deadline) && (
          <p className="mt-3 text-sm">
            Deadline passed. Add a good-cause explanation if the payer accepts late appeals.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {q.data?.extended && <Button variant="secondary" onClick={() => editEvidence(r)}>Verify evidence</Button>}
          {q.data?.extended && r.has_letter && r.appeal_id && <Button variant="secondary" onClick={() => run(`review:${r.appeal_id}`, async () => { await rpc("appeal_review_0186", { p_appeal: r.appeal_id }); return "Letter review recorded."; })}>Review letter</Button>}
          {r.category !== "eligibility" && (r.status === "not_started" || r.status === "draft") && (
            <Button
              variant="secondary"
              loading={busy === `gen:${r.denial_id}`}
              onClick={() => onGenerate(r)}
            >
              {r.has_letter ? "Regenerate" : "Generate letter"}
            </Button>
          )}
          {r.has_letter && r.appeal_id && (
            <Button variant="secondary" onClick={() => onDownload([r.appeal_id!])}>
              PDF
            </Button>
          )}
          {r.appeal_id && (
            <Button variant="ghost" onClick={() => onTrack(r)}>
              Track
            </Button>
          )}
        </div>
      </Card>
    );
  }

  function TrackModal({ row, onClose }: { row: Row; onClose: () => void }) {
    const [status, setStatus] = useState(NEXT[row.status]?.[0]?.[0] ?? "");
    const [when, setWhen] = useState(today());
    const [linkRemit, setLinkRemit] = useState(false);
    const save = () =>
      run("status", async () => {
        await rpc("appeal_set_status", {
          p_appeal: row.appeal_id,
          p_status: status,
          p_date: when,
          p_recovered: null,
        });
        // Lost appeals write off the Recovery line only after the user confirms in the dialog.
        if (status === "lost") {
          onClose();
          setWriteOff(row);
        }
        return status === "won" || status === "partly_won"
          ? `Status changed to ${STATUS[status]?.[0]}. Recovery now shows "Won – awaiting payment" until the 835 payment arrives.`
          : `Status changed to ${STATUS[status]?.[0] ?? status}.`;
      });
    return (
      <Modal open onClose={onClose} title={`Appeal · claim ${row.claim_ref ?? ""}`}>
        <div className="space-y-4 text-sm">
          <p>
            {row.payer} · {usdCents(row.amount)} denied · {STATUS[row.status]?.[0]}
          </p>
          <dl className="grid grid-cols-3 gap-2">
            <div>
              <dt className="font-medium">Sent</dt>
              <dd>{date(row.sent_at) || "-"}</dd>
            </div>
            <div>
              <dt className="font-medium">Pending</dt>
              <dd>{date(row.pending_at) || "-"}</dd>
            </div>
            <div>
              <dt className="font-medium">Closed</dt>
              <dd>{date(row.closed_at) || "-"}</dd>
            </div>
          </dl>
          <fieldset>
            <legend className="label">Attachments checklist</legend>
            {row.attachments.map((a) => (
              <Checkbox
                key={a.key}
                label={a.label}
                checked={a.done}
                disabled={busy === `att:${a.key}`}
                onChange={(e) =>
                  run(`att:${a.key}`, async () => {
                    await rpc("appeal_set_attachment", {
                      p_appeal: row.appeal_id,
                      p_key: a.key,
                      p_done: e.target.checked,
                    });
                  })
                }
              />
            ))}
          </fieldset>
          {NEXT[row.status]?.length ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="New status">
                <Select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  options={NEXT[row.status]}
                />
              </Field>
              <Field label="Date">
                <Input
                  type="date"
                  max={today()}
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                />
              </Field>
            </div>
          ) : null}
          {["sent", "pending", "won", "partly_won"].includes(row.status) && (
            <FeatureGate flag="recovery_autopilot" orgId={orgId}>
              <div className="rounded-md border border-slate-200 p-3">
                <div className="font-medium">Recovered (matched remits)</div>
                <p className="text-xs text-muted-foreground">
                  Recovered dollars are proved only by an 835 payment line from your own uploads,
                  dated after the appeal was sent.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {row.recovered_amount !== null && row.recovered_amount > 0 && (
                    <Badge tone="green">{usdCents(row.recovered_amount)} recovered</Badge>
                  )}
                  <Button variant="secondary" onClick={() => setLinkRemit(true)}>
                    Link remit
                  </Button>
                </div>
              </div>
            </FeatureGate>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            {NEXT[row.status]?.length ? (
              <Button
                loading={busy === "status"}
                disabled={!status}
                hint={!status ? "Choose a new status" : undefined}
                onClick={save}
              >
                Save status
              </Button>
            ) : null}
          </div>
          <p className="text-xs">Every status change is written to the audit log.</p>
          {linkRemit && <LinkRemitModal row={row} onClose={() => setLinkRemit(false)} />}
        </div>
      </Modal>
    );
  }

  function LinkRemitModal({ row, onClose }: { row: Row; onClose: () => void }) {
    const candidates = useAsync(
      () =>
        invoke<{
          remits: {
            remit_id: string;
            paid: number;
            check_date: string | null;
            check_number: string | null;
            payer: string;
          }[];
        }>("appeals", { action: "remit_candidates", appeal_id: row.appeal_id }).then(
          (r) => r.remits,
        ),
      [row.appeal_id],
    );
    const [picked, setPicked] = useState<string>("");
    const link = () =>
      run("link", async () => {
        await invoke("appeals", {
          action: "link_remit",
          appeal_id: row.appeal_id,
          remit_id: picked,
        });
        onClose();
        return "Payment linked. The recovered amount now comes from that 835 line.";
      });
    return (
      <Modal
        open
        onClose={onClose}
        title={`Link remit · claim ${row.claim_ref ?? ""}`}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              loading={busy === "link"}
              disabled={!picked}
              hint={!picked ? "Choose a payment line" : undefined}
              onClick={link}
            >
              Link payment
            </Button>
          </>
        }
      >
        <Loadable state={candidates}>
          {(remits) =>
            remits.length === 0 ? (
              <p className="text-sm">
                No 835 payment lines for this claim yet. Upload the remittance file first.
              </p>
            ) : (
              <div className="space-y-2 text-sm">
                <p>Only payment lines for this claim from your own 835 uploads are listed.</p>
                {remits.map((m) => (
                  <label
                    key={m.remit_id}
                    className="flex items-center gap-3 rounded-md border border-slate-200 p-3"
                  >
                    <input
                      type="radio"
                      name="remit"
                      value={m.remit_id}
                      checked={picked === m.remit_id}
                      onChange={() => setPicked(m.remit_id)}
                    />
                    <span className="flex-1">
                      {m.payer} · {m.check_date ? date(m.check_date) : "No date"}
                      {m.check_number ? ` · Check ${m.check_number}` : ""}
                    </span>
                    <span className="font-medium">{usdCents(m.paid)}</span>
                  </label>
                ))}
              </div>
            )
          }
        </Loadable>
      </Modal>
    );
  }
}

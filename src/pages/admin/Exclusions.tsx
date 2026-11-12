import { TestBadge } from "@/components/ui/TestBadge";
import { useRef, useState } from "react";
import { Link } from "@/lib/router-compat";
import { errorText, invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateTime } from "@/lib/format";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Loadable,
  Modal,
  PageHeader,
  Textarea,
} from "@/components/ui";
import {
  REVIEW_DECISION_LABEL,
  canReverseConfirmation,
  confirmMatchQuestion,
  exclusionListLabel,
  reportsReadyForRelease,
} from "@/lib/exclusions";

type Check = {
  id: string;
  org: string;
  is_test?: boolean;
  open_repeats?: number;
  org_id: string;
  run_id: string;
  subject_type: string;
  subject_name: string;
  subject_npi: string | null;
  source: string;
  result: string;
  matched_record: Record<string, unknown> | null;
  data_version: string;
  checked_at: string;
  review_decision: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  reviewer: string | null;
};

/** Possible matches with the LEIE/SAM record side by side, Confirm / Clear (PRD 8.7, 12.3). */
type Waiting = {
  run_id: string;
  org_id: string;
  org: string;
  is_test?: boolean;
  month: string;
  reason: string | null;
  held_at: string;
  business_days: number;
};

function useReportRelease() {
  const [pending, setPending] = useState<{ run: string; name: string; note: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const request = (r: Parameters<typeof reportsReadyForRelease>[0], org: string, note: string) => {
    const runs = reportsReadyForRelease(r);
    if (!runs.length) return;
    setPending((previous) => [...previous, ...runs.filter(run => !previous.some(p => p.run === run))
      .map(run => ({ run, name: `${org} · report ${run}`, note }))]);
    setError(null);
    setOpen(true);
  };
  const confirm = async () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      for (const p of pending) {
        await invoke("audit-action", { action: "republish", run_id: p.run, change_note: p.note });
        // Remove only successful releases; retry must not create another published version.
        setPending(previous => previous.filter(row => row.run !== p.run));
      }
      setOpen(false);
    } catch (e) {
      setError(errorText(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  return { request, view: <>
    {pending.length > 0 && <div className="mb-4">
      <Alert kind="info">Review saved. {pending.length} report(s) awaiting release confirmation.</Alert>
      <Button variant="secondary" onClick={() => setOpen(true)}>Review report release</Button>
    </div>}
    <Modal open={open} onClose={() => { if (!busy) setOpen(false); }} title="Release report to client?" footer={<>
      <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Keep unreleased</Button>
      <Button loading={busy} disabled={busy || !pending.length} onClick={confirm}>Release to client</Button>
    </>}>
      <div className="space-y-3 text-sm">
        <p>Confirming will publish these reports and release them to the client:</p>
        <ul className="list-disc pl-5 break-words">{pending.map(p => <li key={p.run}>{p.name}</li>)}</ul>
        <p>Do not release a report while its ledger fix or other required work is pending.</p>
        {error && <Alert kind="error">{error}</Alert>}
      </div>
    </Modal>
  </> };
}

/** Monthly audits held for review by exception (high alert, data quality below 90, exclusion match). */
function MonthlyReviewQueue() {
  const releaseConfirmation = useReportRelease();
  const q = useAsync(() => rpc<Waiting[]>("admin_monitoring_review_queue", {}), []);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const release = async (w: Waiting) => {
    setMsg(null);
    setBusy(w.run_id);
    try {
      const note = (notes[w.run_id] ?? "").trim();
      const r = await rpc<{ run_id: string; still_held: boolean }>(
        "admin_release_monitoring_review",
        { p_run: w.run_id, p_note: note },
      );
      releaseConfirmation.request(r, `${w.org} · ${monthLabel(w.month)}`, `Monthly review: ${note}`);
      setMsg({
        kind: "success",
        text: r.still_held
          ? "Saved. An exclusion match for this audit still needs review below."
          : "Reviewed. Report release requires confirmation.",
      });
      q.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const monthLabel = (m: string) =>
    new Date(m + "T00:00:00Z").toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  return (
    <section className="mb-8" aria-labelledby="monthly-review-h">
      <h2 id="monthly-review-h" className="mb-1 text-lg font-semibold">
        Monthly audits waiting for review
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Held instead of publishing automatically. The practice sees nothing for that month until you
        publish.
      </p>
      {msg && (
        <div className="mb-3">
          <Alert kind={msg.kind}>{msg.text}</Alert>
        </div>
      )}
      {releaseConfirmation.view}
      <Loadable state={q}>
        {(rows) =>
          rows.length === 0 ? (
            <Alert kind="success">No monthly audits waiting.</Alert>
          ) : (
            <div className="space-y-4">
              {rows.map((w) => (
                <Card
                  key={w.run_id}
                  title={
                    <>
                      {w.org} · {monthLabel(w.month)}
                      <TestBadge show={w.is_test} />
                    </>
                  }
                  subtitle={`Waiting since ${dateTime(w.held_at)}`}
                  actions={
                    <Badge tone={w.business_days > 2 ? "red" : "amber"}>
                      {w.business_days > 2
                        ? `Overdue · ${w.business_days} business days`
                        : `${w.business_days} business day${w.business_days === 1 ? "" : "s"}`}
                    </Badge>
                  }
                >
                  <ul className="mb-3 list-disc pl-5 text-sm">
                    {(w.reason ?? "Waiting for review").split("; ").map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  <div className="mb-3 flex flex-wrap gap-3 text-sm">
                    <Link className="underline" to={`/admin/audits/${w.run_id}/report`}>
                      Preview report
                    </Link>
                    <Link className="underline" to={`/admin/orgs/${w.org_id}`}>
                      Practice and alerts
                    </Link>
                  </div>
                  <Textarea
                    rows={2}
                    aria-label="What you checked"
                    placeholder="What did you check? (required, saved in the audit log)"
                    value={notes[w.run_id] ?? ""}
                    onChange={(e) => setNotes({ ...notes, [w.run_id]: e.target.value })}
                  />
                  <div className="mt-2">
                    <Button
                      loading={busy === w.run_id}
                      disabled={!(notes[w.run_id] ?? "").trim()}
                      hint="Enter a verification note first"
                      onClick={() => release(w)}
                    >
                      Publish report
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )
        }
      </Loadable>
    </section>
  );
}

export default function Exclusions() {
  const releaseConfirmation = useReportRelease();
  const [all, setAll] = useState(false);
  const q = useAsync(() => rpc<Check[]>("admin_exclusion_queue", { p_all: all }), [all]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busyCheck, setBusyCheck] = useState<string | null>(null);
  const [cardErr, setCardErr] = useState<{ id: string; text: string } | null>(null); // shown on the card, not only at the page top
  const [confirming, setConfirming] = useState<Check | null>(null);
  const [reversing, setReversing] = useState<Check | null>(null);
  const [reverseNote, setReverseNote] = useState("");
  const reverse = async () => {
    const c = reversing;
    if (!c || busyCheck) return;
    setBusyCheck(c.id + "reverse");
    setMsg(null);
    try {
      const r = await rpc<{ run_id: string; still_held: boolean; released_runs?: string[] }>(
        "admin_reverse_exclusion_confirmation",
        { p_check: c.id, p_note: reverseNote.trim() },
      );
      releaseConfirmation.request(r, c.org, "Exclusion confirmation reversed");
      setReversing(null);
      setMsg({
        kind: "success",
        text: `${c.subject_name} is now cleared (different person) and remembered for future audits. The original confirmation stays in the history.`,
      });
      await q.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusyCheck(null);
    }
  };
  const review = async (c: Check, decision: "confirmed" | "cleared") => {
    if (busyCheck) return; // one decision at a time: repeated clicks used to republish the report many times
    if (!(notes[c.id] ?? "").trim()) {
      setCardErr({
        id: c.id,
        text: "Write how you verified this person before saving (for example: DOB and state compared).",
      });
      return;
    }
    setBusyCheck(c.id + decision);
    setMsg(null);
    setCardErr(null);
    let saved = false;
    try {
      const r = await rpc<{ run_id: string; still_held: boolean; released_runs?: string[] }>(
        "admin_review_exclusion",
        { p_check: c.id, p_decision: decision, p_note: notes[c.id] ?? "" },
      );
      saved = true;
      releaseConfirmation.request(r, c.org, `Exclusion ${decision}`);
      setMsg({
        kind: "success",
        text: r.still_held
          ? "Saved. Other matches for this audit still need review."
          : "Saved. Report release requires confirmation.",
      });
      await q.reload(true);
    } catch (e) {
      if (saved) {
        setMsg({
          kind: "error",
          text: `Decision saved, but the queue could not be refreshed: ${errorText(e)}`,
        });
        await q.reload(true);
      } else setCardErr({ id: c.id, text: `Not saved: ${errorText(e)}` });
    } finally {
      setBusyCheck(null);
    }
  };
  return (
    <div>
      <PageHeader
        title="Review queue"
        subtitle="Monthly audits held for review, and exclusion matches. A possible match is never shown to the practice until an admin verifies it (NPI, DOB, state)."
      />
      <MonthlyReviewQueue />
      {releaseConfirmation.view}
      <h2 className="mb-3 text-lg font-semibold">Exclusion matches</h2>
      <div className="mb-4">
        <Checkbox
          label="Show reviewed matches too"
          checked={all}
          onChange={(e) => setAll(e.target.checked)}
        />
      </div>
      {msg && (
        <div className="mb-4">
          <Alert kind={msg.kind}>{msg.text}</Alert>
        </div>
      )}
      <Loadable state={q}>
        {(rows) =>
          rows.length === 0 ? (
            <Alert kind="success">No matches waiting for review.</Alert>
          ) : (
            <div className="space-y-4">
              {rows.map((c) => (
                <Card
                  key={c.id}
                  title={
                    <>
                      {c.subject_name} · {c.org}
                      <TestBadge show={c.is_test} />
                    </>
                  }
                  subtitle={`${c.source} · ${c.data_version} · checked ${dateTime(c.checked_at)}${c.open_repeats ? ` · also found on ${c.open_repeats} later check${c.open_repeats === 1 ? "" : "s"} (one decision covers all)` : ""}`}
                  actions={
                    <Badge tone={c.result === "confirmed_match" ? "red" : "amber"}>
                      {c.result === "confirmed_match" ? "Name + NPI match" : "Name match only"}
                    </Badge>
                  }
                >
                  <div className="grid gap-4 md:grid-cols-2 text-sm">
                    <div className="rounded-md bg-slate-50 p-3">
                      <div className="mb-1 font-medium">On file at the practice</div>
                      <div>Name: {c.subject_name}</div>
                      <div>Type: {c.subject_type}</div>
                      <div>NPI: {c.subject_npi ?? "-"}</div>
                    </div>
                    <div className="rounded-md bg-red-50 p-3">
                      <div className="mb-1 font-medium">Exclusion list record</div>
                      {Object.entries(c.matched_record ?? {}).map(([k, v]) => (
                        <div key={k}>
                          {k.replace(/_/g, " ")}: {String(v ?? "-")}
                        </div>
                      ))}
                    </div>
                  </div>
                  {c.review_decision ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <p>
                        Reviewed:{" "}
                        <strong>
                          {REVIEW_DECISION_LABEL[c.review_decision] ?? c.review_decision}
                        </strong>{" "}
                        by {c.reviewer} on {dateTime(c.reviewed_at)} - {c.review_note}
                      </p>
                      {canReverseConfirmation(c.review_decision) && (
                        <Button
                          variant="secondary"
                          disabled={!!busyCheck}
                          onClick={() => {
                            setReversing(c);
                            setReverseNote("");
                          }}
                        >
                          Reverse confirmed match
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2">
                      <Textarea
                        rows={2}
                        placeholder="How did you verify? (required, e.g. DOB and state compared)"
                        value={notes[c.id] ?? ""}
                        onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })}
                      />
                      {cardErr?.id === c.id && <Alert kind="error">{cardErr.text}</Alert>}
                      {!(notes[c.id] ?? "").trim() && (
                        <p className="text-xs">
                          Write how you verified this person to enable both buttons.
                        </p>
                      )}
                      {/* Confirm is kept apart and outlined red so it is never clicked in place of Clear; ghost avoids the dashboard flow fill. */}
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <Button
                          variant="secondary"
                          disabled={!!busyCheck || !(notes[c.id] ?? "").trim()}
                          hint={busyCheck ? undefined : "Enter a verification note first"}
                          loading={busyCheck === c.id + "cleared"}
                          onClick={() => review(c, "cleared")}
                        >
                          Clear (different person)
                        </Button>
                        <Button
                          variant="ghost"
                          className="border-2 border-red-700 text-red-700 hover:bg-red-50"
                          loading={busyCheck === c.id + "confirmed"}
                          disabled={!!busyCheck || !(notes[c.id] ?? "").trim()}
                          hint={busyCheck ? undefined : "Enter a verification note first"}
                          onClick={() => setConfirming(c)}
                        >
                          Confirm match (excluded)
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )
        }
      </Loadable>
      <Modal
        open={!!confirming}
        onClose={() => setConfirming(null)}
        title="Are you sure?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(null)}>
              Go back
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const c = confirming;
                setConfirming(null);
                if (c) void review(c, "confirmed");
              }}
            >
              Yes, confirm match
            </Button>
          </>
        }
      >
        {confirming && (
          <div className="space-y-2 text-sm">
            <p>
              <strong>{confirmMatchQuestion(confirming.subject_name, confirming.source)}</strong>
            </p>
            <p>
              Person: {confirming.subject_name} · List: {exclusionListLabel(confirming.source)}
            </p>
            <p>
              A confirmed match is reported to the practice as an excluded person on staff. If you
              are not certain, go back and choose Clear (different person).
            </p>
          </div>
        )}
      </Modal>
      <Modal
        open={!!reversing}
        onClose={() => {
          if (!busyCheck) setReversing(null);
        }}
        title="Reverse confirmed match"
        footer={
          <>
            <Button variant="secondary" disabled={!!busyCheck} onClick={() => setReversing(null)}>
              Cancel
            </Button>
            <Button
              loading={!!busyCheck}
              disabled={!reverseNote.trim()}
              hint="Enter a note to reverse"
              onClick={reverse}
            >
              Reverse and clear
            </Button>
          </>
        }
      >
        {reversing && (
          <div className="space-y-2 text-sm">
            <p>
              {reversing.subject_name} on the {exclusionListLabel(reversing.source)} list will be
              set to Cleared (different person) and remembered for future audits of this practice.
              The original confirmation stays in the history. You will be asked for your
              authenticator code.
            </p>
            <Textarea
              rows={2}
              aria-label="Why are you reversing this?"
              placeholder="Why are you reversing this? (required, saved with the decision)"
              value={reverseNote}
              onChange={(e) => setReverseNote(e.target.value)}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

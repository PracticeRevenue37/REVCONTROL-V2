import { useState } from "react";
import { errorText, invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateTime } from "@/lib/format";
import { Alert, Badge, Button, Card, Checkbox, Loadable, PageHeader, Textarea } from "@/components/ui";

type Check = { id: string; org: string; org_id: string; run_id: string; subject_type: string; subject_name: string; subject_npi: string | null;
  source: string; result: string; matched_record: Record<string, unknown> | null; data_version: string; checked_at: string;
  review_decision: string | null; review_note: string | null; reviewed_at: string | null; reviewer: string | null };

/** Possible matches with the LEIE/SAM record side by side, Confirm / Clear (PRD 8.7, 12.3). */
export default function Exclusions() {
  const [all, setAll] = useState(false);
  const q = useAsync(() => rpc<Check[]>("admin_exclusion_queue", { p_all: all }), [all]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const review = async (c: Check, decision: "confirmed" | "cleared") => {
    setMsg(null);
    try {
      const r = await rpc<{ run_id: string; still_held: boolean }>("admin_review_exclusion", { p_check: c.id, p_decision: decision, p_note: notes[c.id] ?? "" });
      if (!r.still_held) await invoke("audit-action", { action: "republish", run_id: r.run_id, change_note: `Exclusion ${decision}` });
      setMsg({ kind: "success", text: r.still_held ? "Saved. Other matches for this audit still need review." : "Saved and the report was published." });
      q.reload(true);
    } catch (e) { setMsg({ kind: "error", text: errorText(e) }); }
  };
  return (
    <div>
      <PageHeader title="Exclusion review" subtitle="A possible match is never shown to the practice until an admin verifies it (NPI, DOB, state)." />
      <div className="mb-4"><Checkbox label="Show reviewed matches too" checked={all} onChange={(e) => setAll(e.target.checked)} /></div>
      {msg && <div className="mb-4"><Alert kind={msg.kind}>{msg.text}</Alert></div>}
      <Loadable state={q}>{(rows) => rows.length === 0 ? <Alert kind="success">No matches waiting for review.</Alert> : (
        <div className="space-y-4">
          {rows.map((c) => (
            <Card key={c.id} title={`${c.subject_name} · ${c.org}`} subtitle={`${c.source} · ${c.data_version} · checked ${dateTime(c.checked_at)}`}
              actions={<Badge tone={c.result === "confirmed_match" ? "red" : "amber"}>{c.result === "confirmed_match" ? "Name + NPI match" : "Name match only"}</Badge>}>
              <div className="grid gap-4 md:grid-cols-2 text-sm">
                <div className="rounded-md bg-slate-50 p-3"><div className="mb-1 font-medium">On file at the practice</div>
                  <div>Name: {c.subject_name}</div><div>Type: {c.subject_type}</div><div>NPI: {c.subject_npi ?? "-"}</div></div>
                <div className="rounded-md bg-red-50 p-3"><div className="mb-1 font-medium">Exclusion list record</div>
                  {Object.entries(c.matched_record ?? {}).map(([k, v]) => <div key={k}>{k.replace(/_/g, " ")}: {String(v ?? "-")}</div>)}</div>
              </div>
              {c.review_decision ? <p className="mt-3 text-sm">Reviewed: <strong>{c.review_decision}</strong> by {c.reviewer} on {dateTime(c.reviewed_at)} - {c.review_note}</p> : (
                <div className="mt-3 space-y-2">
                  <Textarea rows={2} placeholder="How did you verify? (required, e.g. DOB and state compared)" value={notes[c.id] ?? ""}
                    onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })} />
                  <div className="flex gap-2"><Button variant="danger" onClick={() => review(c, "confirmed")}>Confirm match</Button>
                    <Button variant="secondary" onClick={() => review(c, "cleared")}>Clear (different person)</Button></div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}</Loadable>
    </div>
  );
}

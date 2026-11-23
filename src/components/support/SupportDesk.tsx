import { useState } from "react";
import { CheckCircle2, Clock, Inbox, MessageCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateTime } from "@/lib/format";
import { looksLikePatientDetails, PATIENT_DETAILS_WARNING } from "@/lib/phi-hint";
import { Alert, Badge, Button, Card, Field, Input, Loadable, Textarea } from "@/components/ui";
import { CallRequestsInbox } from "./CallRequestsInbox";

type Ticket = {
  id: string;
  org_id: string;
  subject: string;
  status: string;
  created_at: string;
  updated_at: string;
  organizations?: { name: string } | null;
};
type Msg = {
  id: string;
  body: string;
  is_staff: boolean;
  author_name: string | null;
  created_at: string;
};

const STATUS: Record<string, [string, "amber" | "blue" | "green"]> = {
  open: ["Waiting for support", "amber"],
  answered: ["Support replied", "blue"],
  resolved: ["Resolved", "green"],
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** Shared help desk: practices ask questions, support staff (admin only) reply. */
export function SupportDesk({ staff }: { staff: boolean }) {
  const { ctx } = useAuth();
  const [filter, setFilter] = useState(staff ? "open" : "all");
  const [selected, setSelected] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const list = useAsync(async () => {
    const q = db
      .from("support_tickets")
      .select("id,org_id,subject,status,created_at,updated_at,organizations(name)")
      .order("updated_at", { ascending: false })
      .limit(200);
    const { data, error } = await q;
    if (error) throw error;
    return data as Ticket[];
  }, [filter]);

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const create = async () => {
    if (!ctx || !subject.trim() || !body.trim()) return;
    setMsg(null);
    const { data, error } = await db
      .from("support_tickets")
      .insert({ org_id: ctx.org_id, subject: subject.trim().slice(0, 200) })
      .select("id")
      .single();
    if (error)
      return setMsg({ kind: "error", text: "Could not send your question. Please try again." });
    const r = await db.from("support_messages").insert({
      ticket_id: data.id,
      body: body.trim().slice(0, 5000),
      author_name: ctx.full_name,
      is_staff: false,
    });
    if (r.error)
      return setMsg({ kind: "error", text: "Could not send your question. Please try again." });
    setSubject("");
    setBody("");
    setSelected(data.id);
    setMsg({ kind: "success", text: "Sent. Our team will reply here." });
    list.reload(true);
  };

  const all = list.data ?? [];
  const count = (s: string) =>
    s === "all" ? all.length : all.filter((t) => t.status === s).length;
  const shown = {
    ...list,
    data: list.data && (filter === "all" ? all : all.filter((t) => t.status === filter)),
  };
  const TILES = [
    ["open", "Waiting for support", Clock, "dash-metric-a"],
    ["answered", "Support replied", MessageCircle, "dash-metric-b"],
    ["resolved", "Resolved", CheckCircle2, "dash-metric-c"],
    ["all", "All requests", Inbox, "dash-metric-d"],
  ] as const;
  return (
    <div className="space-y-6">
      {staff && ctx?.role === "admin" && <CallRequestsInbox />}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TILES.map(([key, label, Icon, cls]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            aria-pressed={filter === key}
            className={`dash-metric ${cls} !flex flex-col items-start gap-1 text-left ${filter === key ? "ring-2 ring-brand-700" : ""}`}
          >
            <Icon className="h-5 w-5" />
            <span className="admin-metric-label block">{label}</span>
            <strong className="block text-2xl">{list.data ? count(key) : "–"}</strong>
            <span className="admin-metric-period block">
              {filter === key ? "Showing now" : "Click to show"}
            </span>
          </button>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          {!staff && (
            <Card title="Ask our team">
              <div className="space-y-3">
                <Field label="Subject" required>
                  <Input
                    value={subject}
                    maxLength={200}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Question about my report"
                  />
                </Field>
                <Field label="Your question" required>
                  <Textarea
                    rows={4}
                    value={body}
                    maxLength={5000}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Please don't include patient names or account numbers."
                  />
                </Field>
                {looksLikePatientDetails(`${subject}\n${body}`) && (
                  <Alert kind="warning">{PATIENT_DETAILS_WARNING}</Alert>
                )}
                <Button
                  onClick={create}
                  disabled={!subject.trim() || !body.trim()}
                  hint={!subject.trim() ? "Enter a subject" : "Write your question"}
                >
                  Send question
                </Button>
              </div>
            </Card>
          )}
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <Card title={staff ? "Requests" : "My questions"}>
            <Loadable state={shown}>
              {(rows) =>
                rows.length === 0 ? (
                  <p className="text-sm text-ink-muted">
                    {all.length > 0 && filter !== "all"
                      ? "No requests match this filter."
                      : staff
                        ? "No requests yet. When a practice asks a question from its Help & support page, it appears here."
                        : "No questions yet. Use the form above to ask our team."}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {rows.map((t) => (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => setSelected(t.id)}
                          className={`w-full rounded-md border p-3 text-left ${selected === t.id ? "border-brand-700 bg-brand-50" : "border-line hover:bg-slate-50"}`}
                        >
                          <span className="block truncate font-semibold text-ink-heading">
                            {t.subject}
                          </span>
                          {staff && (
                            <span className="block truncate text-xs text-ink-muted">
                              {t.organizations?.name}
                            </span>
                          )}
                          <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                            <Badge tone={STATUS[t.status]?.[1] ?? "gray"}>
                              {STATUS[t.status]?.[0] ?? t.status}
                            </Badge>
                            {dateTime(t.updated_at)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              }
            </Loadable>
          </Card>
        </div>
        <div className="min-w-0">
          {selected ? (
            <Thread key={selected} id={selected} staff={staff} onChange={() => list.reload(true)} />
          ) : (
            <Card>
              <p className="text-sm text-ink-muted">Choose a request to see the conversation.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Thread({ id, staff, onChange }: { id: string; staff: boolean; onChange: () => void }) {
  const { ctx } = useAuth();
  const [reply, setReply] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const t = useAsync(async () => {
    const [a, b] = await Promise.all([
      db
        .from("support_tickets")
        .select("id,org_id,subject,status,created_at,updated_at,organizations(name)")
        .eq("id", id)
        .single(),
      db
        .from("support_messages")
        .select("id,body,is_staff,author_name,created_at")
        .eq("ticket_id", id)
        .order("created_at"),
    ]);
    if (a.error) throw a.error;
    if (b.error) throw b.error;
    return { ticket: a.data as Ticket, messages: b.data as Msg[] };
  }, [id]);
  const send = async () => {
    if (!reply.trim()) return;
    setErr(null);
    const { error } = await db.from("support_messages").insert({
      ticket_id: id,
      body: reply.trim().slice(0, 5000),
      is_staff: staff,
      author_name: ctx?.full_name ?? null,
    });
    if (error) return setErr("Could not send. Please try again.");
    setReply("");
    t.reload(true);
    onChange();
  };
  const setStatus = async (status: string) => {
    const { error } = await db.from("support_tickets").update({ status }).eq("id", id);
    if (error) return setErr("Could not update. Please try again.");
    t.reload(true);
    onChange();
  };
  return (
    <Loadable state={t}>
      {({ ticket, messages }) => (
        <Card
          title={ticket.subject}
          subtitle={staff ? ticket.organizations?.name : undefined}
          actions={
            <Badge tone={STATUS[ticket.status]?.[1] ?? "gray"}>
              {STATUS[ticket.status]?.[0] ?? ticket.status}
            </Badge>
          }
        >
          <ol className="space-y-3">
            {messages.map((m) => (
              <li
                key={m.id}
                className={`rounded-md p-3 ${m.is_staff ? "bg-brand-50" : "bg-slate-50"}`}
              >
                <p className="text-xs font-semibold text-ink-muted">
                  {m.is_staff
                    ? `REVCONTROL support${m.author_name ? ` · ${m.author_name}` : ""}`
                    : (m.author_name ?? "Practice")}{" "}
                  · {dateTime(m.created_at)}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-ink-heading">{m.body}</p>
              </li>
            ))}
          </ol>
          {err && (
            <div className="mt-3">
              <Alert kind="error">{err}</Alert>
            </div>
          )}
          <div className="mt-4 space-y-3">
            <Field label={staff ? "Reply to the practice" : "Add a message"}>
              <Textarea
                rows={3}
                value={reply}
                maxLength={5000}
                onChange={(e) => setReply(e.target.value)}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button onClick={send} disabled={!reply.trim()} hint="Write a reply to send">
                Send
              </Button>
              {ticket.status !== "resolved" ? (
                <Button variant="secondary" onClick={() => setStatus("resolved")}>
                  Mark resolved
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setStatus("open")}>
                  Reopen
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}
    </Loadable>
  );
}

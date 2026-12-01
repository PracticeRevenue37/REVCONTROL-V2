import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Inbox, MessageCircle, PlayCircle, Archive } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateTime } from "@/lib/format";
import { looksLikePatientDetails, PATIENT_DETAILS_WARNING } from "@/lib/phi-hint";
import {
  formatTicketDue,
  formatTicketNumber,
  isTicketOverdue,
  normalizeTicketStatus,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from "@/lib/support-sla";
import { Alert, Badge, Button, Card, Field, Input, Loadable, Select, Textarea } from "@/components/ui";
import { CallRequestsInbox } from "./CallRequestsInbox";

type Ticket = {
  id: string;
  org_id: string;
  ticket_number?: number | null;
  subject: string;
  status: string;
  category?: string | null;
  priority?: string | null;
  assigned_to?: string | null;
  assigned_name?: string | null;
  due_at?: string | null;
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
type StaffUser = { user_id: string; full_name: string; role: string };

const EXTENDED_SELECT =
  "id,org_id,ticket_number,subject,status,category,priority,assigned_to,assigned_name,due_at,created_at,updated_at,organizations(name)";
const LEGACY_SELECT = "id,org_id,subject,status,created_at,updated_at,organizations(name)";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const isMissingCol = (err: { code?: string } | null | undefined) => err?.code === "42703";

const CATEGORY_OPTIONS = Object.entries(TICKET_CATEGORIES) as [TicketCategory, string][];
const PRIORITY_OPTIONS = (
  Object.entries(TICKET_PRIORITIES) as [TicketPriority, (typeof TICKET_PRIORITIES)[TicketPriority]][]
).map(([k, v]) => [k, `${v.label} (${v.targetLabel})`] as [string, string]);
const STATUS_OPTIONS = (
  Object.entries(TICKET_STATUSES) as [TicketStatus, (typeof TICKET_STATUSES)[TicketStatus]][]
).map(([k, v]) => [k, v.label] as [string, string]);

/** Shared help desk: practices ask questions, support staff (admin only) reply. */
export function SupportDesk({ staff }: { staff: boolean }) {
  const { ctx } = useAuth();
  const [filter, setFilter] = useState(staff ? "open" : "all");
  const [selected, setSelected] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const list = useAsync(async () => {
    let res = await db
      .from("support_tickets")
      .select(EXTENDED_SELECT)
      .order("updated_at", { ascending: false })
      .limit(200);
    if (isMissingCol(res.error)) {
      res = await db
        .from("support_tickets")
        .select(LEGACY_SELECT)
        .order("updated_at", { ascending: false })
        .limit(200);
    }
    if (res.error) throw res.error;
    return res.data as Ticket[];
  }, [filter]);

  const staffUsers = useAsync(
    async () =>
      staff && ctx?.role === "admin"
        ? ((await rpc<StaffUser[]>("admin_list_users")) ?? []).filter((u) => u.role === "admin")
        : ([] as StaffUser[]),
    [staff, ctx?.role],
  );

  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<TicketCategory>("general");
  const [priority, setPriority] = useState<TicketPriority>("normal");
  const [body, setBody] = useState("");
  const create = async () => {
    if (!ctx || !subject.trim() || !body.trim()) return;
    setMsg(null);
    let res = await db
      .from("support_tickets")
      .insert({
        org_id: ctx.org_id,
        subject: subject.trim().slice(0, 200),
        category,
        priority,
      })
      .select("id")
      .single();
    if (isMissingCol(res.error)) {
      res = await db
        .from("support_tickets")
        .insert({ org_id: ctx.org_id, subject: subject.trim().slice(0, 200) })
        .select("id")
        .single();
    }
    if (res.error)
      return setMsg({ kind: "error", text: "Could not send your question. Please try again." });
    const r = await db.from("support_messages").insert({
      ticket_id: res.data.id,
      body: body.trim().slice(0, 5000),
      author_name: ctx.full_name,
      is_staff: false,
    });
    if (r.error)
      return setMsg({ kind: "error", text: "Could not send your question. Please try again." });
    setSubject("");
    setCategory("general");
    setPriority("normal");
    setBody("");
    setSelected(res.data.id);
    setMsg({ kind: "success", text: "Sent. Our team will reply here." });
    list.reload(true);
  };

  const all = list.data ?? [];
  const count = (s: string) => {
    if (s === "all") return all.length;
    if (s === "overdue") return all.filter((t) => isTicketOverdue(t)).length;
    return all.filter((t) => normalizeTicketStatus(t.status) === s).length;
  };
  const shown = {
    ...list,
    data:
      list.data &&
      (filter === "all"
        ? all
        : filter === "overdue"
          ? all.filter((t) => isTicketOverdue(t))
          : all.filter((t) => normalizeTicketStatus(t.status) === filter)),
  };
  const TILES = [
    ["open", "Open", Clock, "dash-metric-a"],
    ["in_progress", "In progress", PlayCircle, "dash-metric-b"],
    ["waiting_on_client", "Waiting on client", MessageCircle, "dash-metric-d"],
    ["overdue", "Overdue", AlertTriangle, "dash-metric-a"],
    ["resolved", "Resolved", CheckCircle2, "dash-metric-c"],
    ["closed", "Closed", Archive, "dash-metric-d"],
    ["all", "All requests", Inbox, "dash-metric-b"],
  ] as const;
  return (
    <div className="space-y-6">
      {staff && ctx?.role === "admin" && <CallRequestsInbox />}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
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
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Category">
                    <Select
                      aria-label="Category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as TicketCategory)}
                      options={CATEGORY_OPTIONS}
                    />
                  </Field>
                  <Field label="Priority">
                    <Select
                      aria-label="Priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TicketPriority)}
                      options={PRIORITY_OPTIONS}
                    />
                  </Field>
                </div>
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
                    {rows.map((t) => {
                      const st = normalizeTicketStatus(t.status);
                      const statusInfo = TICKET_STATUSES[st];
                      const prio = (t.priority as TicketPriority | undefined) ?? "normal";
                      const prioInfo = TICKET_PRIORITIES[prio] ?? TICKET_PRIORITIES.normal;
                      const catLabel =
                        TICKET_CATEGORIES[(t.category as TicketCategory | undefined) ?? "general"] ??
                        "General question";
                      const overdue = isTicketOverdue(t);
                      const num = formatTicketNumber(t.ticket_number);
                      return (
                        <li key={t.id}>
                          <button
                            type="button"
                            onClick={() => setSelected(t.id)}
                            className={`w-full rounded-md border p-3 text-left ${selected === t.id ? "border-brand-700 bg-brand-50" : "border-line hover:bg-slate-50"}`}
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate font-semibold text-ink-heading">
                                {num ? `${num} · ` : ""}
                                {t.subject}
                              </span>
                            </span>
                            {staff && (
                              <span className="block truncate text-xs text-ink-muted">
                                {t.organizations?.name}
                                {t.assigned_name ? ` · Owner: ${t.assigned_name}` : " · Unassigned"}
                              </span>
                            )}
                            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                              <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                              <Badge tone={prioInfo.tone}>{prioInfo.label}</Badge>
                              {overdue && <Badge tone="red">Overdue</Badge>}
                              <span>{catLabel}</span>
                            </span>
                            <span className="mt-1 block text-xs text-ink-muted">
                              {t.due_at ? `Due ${formatTicketDue(t.due_at)}` : dateTime(t.updated_at)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )
              }
            </Loadable>
          </Card>
        </div>
        <div className="min-w-0">
          {selected ? (
            <Thread
              key={selected}
              id={selected}
              staff={staff}
              staffUsers={staffUsers.data ?? []}
              onChange={() => list.reload(true)}
            />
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

function Thread({
  id,
  staff,
  staffUsers,
  onChange,
}: {
  id: string;
  staff: boolean;
  staffUsers: StaffUser[];
  onChange: () => void;
}) {
  const { ctx } = useAuth();
  const [reply, setReply] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [savingMeta, setSavingMeta] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const t = useAsync(async () => {
    let a = await db.from("support_tickets").select(EXTENDED_SELECT).eq("id", id).single();
    if (isMissingCol(a.error)) {
      a = await db.from("support_tickets").select(LEGACY_SELECT).eq("id", id).single();
    }
    const b = await db
      .from("support_messages")
      .select("id,body,is_staff,author_name,created_at")
      .eq("ticket_id", id)
      .order("created_at");
    if (a.error) throw a.error;
    if (b.error) throw b.error;
    return { ticket: a.data as Ticket, messages: b.data as Msg[] };
  }, [id]);
  const [editStatus, setEditStatus] = useState<TicketStatus>("open");
  const [editPriority, setEditPriority] = useState<TicketPriority>("normal");
  const [editCategory, setEditCategory] = useState<TicketCategory>("general");
  const [editOwner, setEditOwner] = useState("");
  useEffect(() => {
    const tk = t.data?.ticket;
    if (!tk) return;
    setEditStatus(normalizeTicketStatus(tk.status));
    setEditPriority(((tk.priority as TicketPriority) ?? "normal"));
    setEditCategory(((tk.category as TicketCategory) ?? "general"));
    setEditOwner(tk.assigned_to ?? "");
  }, [t.data?.ticket]);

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
    setErr(null);
    const { error } = await db.from("support_tickets").update({ status }).eq("id", id);
    if (error) return setErr("Could not update. Please try again.");
    t.reload(true);
    onChange();
  };
  const saveStaffDetails = async () => {
    setErr(null);
    setSavedNote(null);
    setSavingMeta(true);
    try {
      await rpc("admin_update_support_ticket", {
        p_ticket: id,
        p_status: editStatus,
        p_priority: editPriority,
        p_category: editCategory,
        p_assigned_to: editOwner || null,
      });
      setSavedNote("Ticket details saved.");
      t.reload(true);
      onChange();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setSavingMeta(false);
    }
  };
  return (
    <Loadable state={t}>
      {({ ticket, messages }) => {
        const st = normalizeTicketStatus(ticket.status);
        const statusInfo = TICKET_STATUSES[st];
        const prio = (ticket.priority as TicketPriority | undefined) ?? "normal";
        const prioInfo = TICKET_PRIORITIES[prio] ?? TICKET_PRIORITIES.normal;
        const catLabel =
          TICKET_CATEGORIES[(ticket.category as TicketCategory | undefined) ?? "general"] ??
          "General question";
        const overdue = isTicketOverdue(ticket);
        const num = formatTicketNumber(ticket.ticket_number);
        const subtitle = [
          staff ? ticket.organizations?.name : null,
          catLabel,
          ticket.assigned_name ? `Owner: ${ticket.assigned_name}` : "Unassigned",
          ticket.due_at ? `Due ${formatTicketDue(ticket.due_at)}` : null,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <Card
            title={num ? `${num} — ${ticket.subject}` : ticket.subject}
            subtitle={subtitle || undefined}
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                <Badge tone={prioInfo.tone}>{prioInfo.label}</Badge>
                {overdue && <Badge tone="red">Overdue</Badge>}
              </div>
            }
          >
            {staff && (
              <div className="mb-4 rounded-md border border-line p-3 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Status">
                    <Select
                      aria-label="Ticket status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as TicketStatus)}
                      options={STATUS_OPTIONS}
                    />
                  </Field>
                  <Field label="Priority">
                    <Select
                      aria-label="Ticket priority"
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as TicketPriority)}
                      options={PRIORITY_OPTIONS}
                    />
                  </Field>
                  <Field label="Category">
                    <Select
                      aria-label="Ticket category"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value as TicketCategory)}
                      options={CATEGORY_OPTIONS}
                    />
                  </Field>
                  <Field label="Assigned owner">
                    <Select
                      aria-label="Assigned owner"
                      value={editOwner}
                      onChange={(e) => setEditOwner(e.target.value)}
                      options={[
                        ["", "Unassigned"],
                        ...staffUsers.map((u) => [u.user_id, u.full_name] as [string, string]),
                      ]}
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" onClick={saveStaffDetails} loading={savingMeta}>
                    Save details
                  </Button>
                  {savedNote && <span className="text-xs text-ink-muted">{savedNote}</span>}
                </div>
              </div>
            )}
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
            {!staff && st === "closed" ? (
              <div className="mt-4">
                <Alert kind="info">
                  This ticket is closed. Open a new request if you need more help.
                </Alert>
              </div>
            ) : (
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
                  {!staff &&
                    (st !== "resolved" ? (
                      <Button variant="secondary" onClick={() => setStatus("resolved")}>
                        Mark resolved
                      </Button>
                    ) : (
                      <Button variant="secondary" onClick={() => setStatus("open")}>
                        Reopen
                      </Button>
                    ))}
                </div>
              </div>
            )}
          </Card>
        );
      }}
    </Loadable>
  );
}

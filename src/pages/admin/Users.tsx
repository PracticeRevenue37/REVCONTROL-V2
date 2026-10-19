import { useMemo, useState } from "react";
import { UserPlus, ShieldAlert } from 'lucide-react';
import { useAdminSearchEntries } from '@/components/ui/admin-presentation';
import { errorText, invoke, rpc } from "@/lib/api";
import { ensureStepUp } from "@/lib/security-client";
import { mfaRequest } from "@/lib/mfa-client";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { Alert, Badge, Button, Card, Field, Input, Loadable, Modal, PageHeader, Select, Table } from "@/components/ui";

type U = { user_id: string; full_name: string; email: string; role: string; mfa_enrolled: boolean; last_sign_in_at: string | null; assignments: number };
const ROLES: [string, string][] = [["coder", "Coder"], ["sales", "Sales"], ["admin", "Admin"]];

/** Invite internal staff, assign roles, MFA status (MFA is enforced for every internal role). */
export default function Users() {
  const { ctx } = useAuth();
  const users = useAsync(() => rpc<U[]>("admin_list_users"), []);
  const [f, setF] = useState({ email: "", full_name: "", role: "coder" });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [disableTarget, setDisableTarget] = useState<U | null>(null);
  const [disableBusy, setDisableBusy] = useState(false);
  const [roleFilter, setRoleFilter] = useState('');
  const entries = useMemo(() => (users.data ?? []).map(user => ({ id: user.user_id, label: user.full_name || user.email, detail: user.role, open: () => { setRoleFilter(user.role); document.getElementById('admin-users-table')?.scrollIntoView({ behavior: 'auto' }); } })), [users.data]);
  useAdminSearchEntries('users', entries);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string; link?: string | null } | null>(null);
  const invite = async () => {
    setMsg(null);
    try {
      const r = await invoke<{ invited_by_email: boolean; link: string | null }>("manage-users", { action: "invite_staff", ...f });
      setMsg({ kind: "success", text: r.invited_by_email ? `Invitation email sent to ${f.email}.` : "User created. Send them this one-time link to set a password (share it securely):", link: r.link });
      setF({ email: "", full_name: "", role: "coder" }); users.reload(true);
      setInviteOpen(false);
    } catch (e) { setMsg({ kind: "error", text: errorText(e) }); }
  };
  const setRole = async (u: U, role: string) => { try { await rpc("admin_set_user_role", { p_user: u.user_id, p_role: role }); users.reload(true); } catch (e) { setMsg({ kind: "error", text: errorText(e) }); } };
  const disable = async (u: U) => {
    setDisableBusy(true);
    try { await invoke("manage-users", { action: "disable_staff", user_id: u.user_id }); users.reload(true); setDisableTarget(null); } catch (e) { setMsg({ kind: "error", text: errorText(e) }); }
    finally { setDisableBusy(false); }
  };
  const [resetEmail, setResetEmail] = useState("");
  const doReset = async (label: string, target: { user_id?: string; email?: string }) => {
    if (!confirm(`Reset two-step sign-in for ${label}? Their authenticator and recovery codes stop working, all their sessions end, and they get an email.`)) return;
    setMsg(null);
    try {
      await ensureStepUp();
      await mfaRequest("admin_reset", target);
      setMsg({ kind: "success", text: `Two-step sign-in reset for ${label}. Their sessions were ended and an email was queued.` });
      users.reload(true);
    } catch (e) { setMsg({ kind: "error", text: errorText(e) }); }
  };
  const resetMfa = (u: U) => doReset(u.email, { user_id: u.user_id });
  return (
    <div>
      <PageHeader title="Users" subtitle="Manage internal staff, roles and two-step sign-in." actions={<Button onClick={() => setInviteOpen(true)}><UserPlus size={17} />Invite staff</Button>} />
      {msg && <div className="mb-4"><Alert kind={msg.kind}>{msg.text}{msg.link && <div className="mt-1 break-all font-mono text-xs">{msg.link}</div>}</Alert></div>}
      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite staff">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Full name"><Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
          <Field label="Role"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} options={ROLES} /></Field>
          <div className="self-end"><Button onClick={invite} disabled={!f.email}>Invite</Button></div>
        </div>
      </Modal>
      <Card title="Reset a practice user's two-step sign-in" className="mt-6">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-3"><Field label="Practice user's email"><Input type="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} /></Field></div>
          <div className="self-end"><Button variant="secondary" disabled={!resetEmail} onClick={() => doReset(resetEmail.trim(), { email: resetEmail.trim() })}>Reset two-step</Button></div>
        </div>
      </Card>
      <div className="admin-mini-stats"><Button variant="secondary" aria-pressed={!roleFilter} onClick={() => setRoleFilter('')}>Total <strong>{users.data?.length ?? '—'}</strong></Button>{ROLES.map(([value, label]) => <Button key={value} variant="secondary" aria-pressed={roleFilter === value} onClick={() => setRoleFilter(roleFilter === value ? '' : value)}>{label}<strong>{users.data?.filter(user => user.role === value).length ?? '—'}</strong></Button>)}</div>
      <Card title="Internal users" className="mt-6">
        <div id="admin-users-table">
        <Loadable state={users}>{(rows) => (
          <Table rows={rows.filter(user => !roleFilter || user.role === roleFilter)} rowKey={(r) => r.user_id} columns={[
            { key: "full_name", header: "Name", render: (r) => <div className="admin-record-identity"><span className="workspace-avatar">{r.full_name?.split(/\s+/).slice(0,2).map(word => word[0]).join('').toUpperCase() || '?'}</span><span><span className="font-medium">{r.full_name}</span><small>{r.email}</small></span></div> },
            { key: "role", header: "Role", render: (r) => r.user_id === ctx?.user_id ? r.role : <Select className="max-w-[140px]" value={r.role} onChange={(e) => setRole(r, e.target.value)} options={ROLES} /> },
            { key: "mfa", header: "MFA", render: (r) => <Badge tone={r.mfa_enrolled ? "green" : "amber"}>{r.mfa_enrolled ? "Enrolled" : "Not yet"}</Badge> },
            { key: "assignments", header: "Assigned practices" }, { key: "last", header: "Last sign-in", render: (r) => dateTime(r.last_sign_in_at) },
            { key: "x", header: "", render: (r) => r.user_id !== ctx?.user_id && <div className="flex gap-1">{ctx?.role === "admin" && r.mfa_enrolled && <Button variant="secondary" className="!py-1" onClick={() => resetMfa(r)}>Reset two-step</Button>}<Button variant="danger" className="!py-1" onClick={() => setDisableTarget(r)}>Disable</Button></div> }]} />
        )}</Loadable>
        </div>
      </Card>
      <Modal open={Boolean(disableTarget)} onClose={() => { if (!disableBusy) setDisableTarget(null); }} title="Disable staff account" footer={<><Button variant="secondary" disabled={disableBusy} onClick={() => setDisableTarget(null)}>Cancel</Button><Button variant="danger" loading={disableBusy} onClick={() => { if (disableTarget) void disable(disableTarget); }}>Disable account</Button></>}><div className="admin-destructive-warning"><ShieldAlert size={25} /><p>Disable {disableTarget?.email}? This user will no longer be able to access their staff account.</p></div></Modal>
    </div>
  );
}

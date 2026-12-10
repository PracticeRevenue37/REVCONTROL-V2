import { useState } from "react";
import { errorText, invoke, rpc } from "@/lib/api";
import { ensureStepUp } from "@/lib/security-client";
import { mfaRequest } from "@/lib/mfa-client";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { dateTime, isValidEmail } from "@/lib/format";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Field,
  Input,
  Loadable,
  PageHeader,
  Select,
  Table,
} from "@/components/ui";

type U = {
  user_id: string;
  full_name: string;
  email: string;
  role: string;
  mfa_enrolled: boolean;
  last_sign_in_at: string | null;
  assignments: number;
  certified_rcm_specialist?: boolean;
  cpc_certified_coder?: boolean;
};
const ROLES: [string, string][] = [
  ["coder", "Coder"],
  ["sales", "Sales"],
  ["admin", "Admin"],
];
export { isValidEmail };

/** Invite internal staff, assign roles, MFA status (MFA is enforced for every internal role). */
export default function Users() {
  const { ctx } = useAuth();
  const users = useAsync(() => rpc<U[]>("admin_list_users"), []);
  const [f, setF] = useState({ email: "", full_name: "", role: "coder" });
  const inviteEmailValid = isValidEmail(f.email);
  const [msg, setMsg] = useState<{
    kind: "success" | "error";
    text: string;
    link?: string | null;
  } | null>(null);
  const invite = async () => {
    if (!isValidEmail(f.email)) return;
    const email = f.email.trim();
    setMsg(null);
    try {
      const r = await invoke<{ invited_by_email: boolean; link: string | null }>("manage-users", {
        action: "invite_staff",
        ...f,
        email,
      });
      setMsg({
        kind: "success",
        text: r.invited_by_email
          ? `Invitation email sent to ${email}.`
          : "User created. Send them this one-time link to set a password (share it securely):",
        link: r.link,
      });
      setF({ email: "", full_name: "", role: "coder" });
      users.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  const setRole = async (u: U, role: string) => {
    try {
      await rpc("admin_set_user_role", { p_user: u.user_id, p_role: role });
      users.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  const setCerts = async (u: U, rcm: boolean, cpc: boolean) => {
    setMsg(null);
    try {
      await rpc(
        "admin_set_user_certifications",
        { p_user: u.user_id, p_rcm_specialist: rcm, p_cpc_coder: cpc },
        { authenticatorOnly: true },
      );
      setMsg({ kind: "success", text: `Updated certifications for ${u.full_name || u.email}.` });
      users.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  const disable = async (u: U) => {
    if (!confirm(`Disable ${u.email}?`)) return;
    try {
      await invoke("manage-users", { action: "disable_staff", user_id: u.user_id });
      users.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  const [resetEmail, setResetEmail] = useState("");
  const resetEmailValid = isValidEmail(resetEmail);
  const doReset = async (label: string, target: { user_id?: string; email?: string }) => {
    if (target.email !== undefined && !isValidEmail(target.email)) return;
    if (
      !confirm(
        `Reset two-step sign-in for ${label}? Their authenticator and recovery codes stop working, all their sessions end, and they get an email.`,
      )
    )
      return;
    setMsg(null);
    try {
      await ensureStepUp();
      await mfaRequest("admin_reset", target);
      setMsg({
        kind: "success",
        text: `Two-step sign-in reset for ${label}. Their sessions were ended and an email was queued.`,
      });
      users.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  const resetMfa = (u: U) => doReset(u.email, { user_id: u.user_id });
  const [unlockEmail, setUnlockEmail] = useState("");
  const unlockEmailValid = isValidEmail(unlockEmail);
  const unlock = async (label: string, target: { user_id?: string; email?: string }) => {
    if (target.email !== undefined && !isValidEmail(target.email)) return;
    if (
      !confirm(`Unlock sign-in for ${label}? Use this only after confirming the person's identity.`)
    )
      return;
    setMsg(null);
    try {
      await ensureStepUp();
      const r = await invoke<{ was_locked: boolean }>("manage-users", {
        action: "unlock_account",
        ...target,
      });
      setMsg({
        kind: "success",
        text: r.was_locked
          ? `${label} was locked – now unlocked and can sign in again.`
          : `${label} was not locked. Nothing to unlock.`,
      });
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  return (
    <div>
      <PageHeader
        title="Users"
        subtitle="Internal staff. MFA is required for every internal role; the first sign-in asks them to set it up."
      />
      {msg && (
        <div className="mb-4">
          <Alert kind={msg.kind}>
            {msg.text}
            {msg.link && <div className="mt-1 break-all font-mono text-xs">{msg.link}</div>}
          </Alert>
        </div>
      )}
      <Card title="Invite staff">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Email">
            <Input
              type="email"
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
            />
          </Field>
          <Field label="Full name">
            <Input
              value={f.full_name}
              onChange={(e) => setF({ ...f, full_name: e.target.value })}
            />
          </Field>
          <Field label="Role">
            <Select
              value={f.role}
              onChange={(e) => setF({ ...f, role: e.target.value })}
              options={ROLES}
            />
          </Field>
          <div className="self-end">
            <Button
              onClick={invite}
              disabled={!inviteEmailValid}
              hint="Enter a valid email to invite"
            >
              Invite
            </Button>
          </div>
        </div>
      </Card>
      <Card title="Reset a practice user's two-step sign-in" className="mt-6">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-3">
            <Field label="Practice user's email">
              <Input
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
              />
            </Field>
          </div>
          <div className="self-end">
            <Button
              variant="secondary"
              disabled={!resetEmailValid}
              hint="Enter a valid email address"
              onClick={() => doReset(resetEmail.trim(), { email: resetEmail.trim() })}
            >
              Reset two-step
            </Button>
          </div>
        </div>
      </Card>
      <Card
        title="Unlock a locked account"
        subtitle="Wrong passwords within 24 hours: 3 = 1-minute wait, 5 = 2 minutes, 6 = 3 minutes, 7–9 = 15 minutes each, 10 = locked until an admin unlocks. A shared network pauses for 5, then 15 minutes after 20 wrong attempts or 5+ emails in an hour. Unlock early here; staff can also be unlocked from the table below."
        className="mt-6"
      >
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-3">
            <Field label="User's email">
              <Input
                type="email"
                value={unlockEmail}
                onChange={(e) => setUnlockEmail(e.target.value)}
              />
            </Field>
          </div>
          <div className="self-end">
            <Button
              variant="secondary"
              disabled={!unlockEmailValid}
              hint="Enter a valid email address"
              onClick={() => unlock(unlockEmail.trim(), { email: unlockEmail.trim() })}
            >
              Unlock
            </Button>
          </div>
        </div>
      </Card>
      <Card title="Internal users" className="mt-6">
        <Loadable state={users}>
          {(rows) => (
            <Table
              rows={rows}
              rowKey={(r) => r.user_id}
              columns={[
                {
                  key: "full_name",
                  header: "Name",
                  className: "min-w-[220px] !whitespace-nowrap !align-middle !text-left",
                  render: (r) => (
                    <>
                      <div className="font-medium">{r.full_name}</div>
                      <div className="text-xs text-slate-500">{r.email}</div>
                    </>
                  ),
                },
                {
                  key: "role",
                  header: "Role",
                  className: "min-w-[120px] !whitespace-nowrap !align-middle !text-left",
                  render: (r) =>
                    r.user_id === ctx?.user_id ? (
                      r.role
                    ) : (
                      <Select
                        aria-label={`Role for ${r.full_name || r.email}`}
                        className="w-[120px] shrink-0"
                        value={r.role}
                        onChange={(e) => setRole(r, e.target.value)}
                        options={ROLES}
                      />
                    ),
                },
                {
                  key: "mfa",
                  header: "MFA",
                  className: "!whitespace-nowrap !align-middle !text-left",
                  render: (r) => (
                    <Badge tone={r.mfa_enrolled ? "green" : "amber"}>
                      {r.mfa_enrolled ? "Enrolled" : "Not yet"}
                    </Badge>
                  ),
                },
                {
                  key: "certifications",
                  header: "Certifications",
                  className: "!whitespace-nowrap !align-middle !text-left",
                  render: (r) => (
                    <div className="grid gap-1">
                      <Checkbox
                        label="Certified RCM Specialist"
                        checked={Boolean(r.certified_rcm_specialist)}
                        onChange={(e) =>
                          setCerts(r, e.target.checked, Boolean(r.cpc_certified_coder))
                        }
                      />
                      <Checkbox
                        label="CPC-certified coder"
                        checked={Boolean(r.cpc_certified_coder)}
                        onChange={(e) =>
                          setCerts(r, Boolean(r.certified_rcm_specialist), e.target.checked)
                        }
                      />
                    </div>
                  ),
                },
                {
                  key: "assignments",
                  header: "Assigned practices",
                  className: "!whitespace-nowrap !align-middle !text-left",
                },
                {
                  key: "last",
                  header: "Last sign-in",
                  className: "!whitespace-nowrap !align-middle !text-left",
                  render: (r) => dateTime(r.last_sign_in_at),
                },
                {
                  key: "x",
                  header: "",
                  className: "!whitespace-nowrap !align-middle !text-left",
                  render: (r) =>
                    r.user_id !== ctx?.user_id && (
                      <div className="flex items-center gap-1">
                        {ctx?.role === "admin" && r.mfa_enrolled && (
                          <Button variant="ghost" className="!py-1" onClick={() => resetMfa(r)}>
                            Reset two-step
                          </Button>
                        )}
                        {ctx?.role === "admin" && (
                          <Button
                            variant="ghost"
                            className="!py-1"
                            onClick={() => unlock(r.email, { user_id: r.user_id })}
                          >
                            Unlock
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          className="!py-1 text-red-600"
                          onClick={() => disable(r)}
                        >
                          Disable
                        </Button>
                      </div>
                    ),
                },
              ]}
            />
          )}
        </Loadable>
      </Card>
    </div>
  );
}

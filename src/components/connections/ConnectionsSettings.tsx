import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText, invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { Alert, Badge, Button, Card, Field, Input, Loadable, Select } from "@/components/ui";
import {
  CONNECTION_STATUS,
  ERROR_TEXT,
  FHIR_VENDORS,
  skippedText,
  type Connection,
} from "@/lib/connections";

/** Settings → Connections: practice owners set up feeds, see status/last sync, Sync now and Disconnect. */
export function ConnectionsSettings() {
  const { ctx } = useAuth();
  const owner = ctx?.role === "practice_owner";
  const q = useAsync(async () => {
    const { data, error } = await supabase
      .from("connections")
      .select(
        "id,org_id,type,vendor,status,last_sync_at,last_error,scopes,drop_path,details,created_at,updated_at,intake_purpose",
      )
      .order("created_at");
    if (error) throw error;
    const ids = (data ?? []).map((c) => c.id);
    const last: Record<string, Record<string, number>> = {};
    if (ids.length) {
      const { data: runs } = await supabase
        .from("sync_runs")
        .select("connection_id,skipped,started_at")
        .in("connection_id", ids)
        .not("finished_at", "is", null)
        .order("started_at", { ascending: false })
        .limit(200);
      for (const r of runs ?? [])
        if (!(r.connection_id in last))
          last[r.connection_id] = (r.skipped ?? {}) as Record<string, number>;
    }
    return (data as (Connection & { intake_purpose?: string })[]).map((c) => ({
      ...c,
      lastSkipped: last[c.id] ?? null,
    }));
  }, []);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [contact, setContact] = useState({ name: "", email: "", payers: "" });
  const run = async (key: string, fn: () => Promise<string>) => {
    setBusy(key);
    setMsg(null);
    try {
      setMsg({ kind: "success", text: await fn() });
      await q.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  if (!owner)
    return (
      <Card title="Connections">
        <p className="text-sm">Only the practice owner can manage data connections.</p>
      </Card>
    );
  const rows = q.data ?? [];
  const find = (type: string, vendor?: string) =>
    rows.find(
      (r) => r.type === type && (!vendor || r.vendor === vendor) && r.status !== "disconnected",
    );
  const request = (type: string, vendor: string, details: Record<string, unknown> = {}) =>
    run(`req:${type}:${vendor}`, async () => {
      await rpc("connection_request", { p_type: type, p_vendor: vendor, p_details: details });
      return "Saved.";
    });

  return (
    <div className="space-y-4">
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Card
        title="Your connections"
        subtitle="Files received automatically go through the same checks as an upload and appear in the Upload center."
      >
        <Loadable state={q}>
          {() =>
            rows.length === 0 ? (
              <p className="py-4 text-sm">No connections yet. Set one up below.</p>
            ) : (
              <div className="ui-table-scroll overflow-x-auto">
                <table className="ui-table min-w-full">
                  <thead>
                    <tr>
                      <th className="th">Connection</th>
                      <th className="th">Status</th>
                      <th className="th">Last sync</th>
                      <th className="th">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((c) => {
                      const [label, tone] = CONNECTION_STATUS[c.status];
                      return (
                        <tr key={c.id}>
                          <td className="td">
                            {c.type === "sftp"
                              ? "Drop folder"
                              : c.type === "clearinghouse"
                                ? `Clearinghouse ERA · ${c.vendor === "availity" ? "Availity" : c.vendor}`
                                : `SMART on FHIR · ${FHIR_VENDORS[c.vendor] ?? c.vendor}`}
                            {c.last_error && (
                              <div className="text-xs">
                                {ERROR_TEXT[c.last_error] ?? "The last sync had a problem."}
                              </div>
                            )}
                          </td>
                          <td className="td">
                            <Badge tone={tone}>{label}</Badge>
                          </td>
                          <td className="td text-xs">
                            {c.last_sync_at ? dateTime(c.last_sync_at) : "Never"}
                            {skippedText(c.lastSkipped) && <div>{skippedText(c.lastSkipped)}</div>}
                          </td>
                          <td className="td">
                            <div className="flex flex-wrap gap-2">
                              {c.type === "sftp" && c.status !== "disconnected" && (
                                <Select
                                  aria-label="Feed purpose"
                                  value={c.intake_purpose ?? "audit"}
                                  options={[
                                    ["audit", "Historical audit data"],
                                    ["pre_submission", "Unsubmitted claim scrubber"],
                                  ]}
                                  onChange={(e) =>
                                    run(`purpose:${c.id}`, async () => {
                                      await rpc("scrub_connection_purpose", {
                                        p_connection: c.id,
                                        p_purpose: e.target.value,
                                      });
                                      return "Feed purpose saved.";
                                    })
                                  }
                                />
                              )}
                              {c.status !== "disconnected" && c.type !== "fhir" && (
                                <Button
                                  variant="secondary"
                                  loading={busy === `sync:${c.id}`}
                                  onClick={() =>
                                    run(`sync:${c.id}`, async () => {
                                      const r = await invoke<{
                                        status: string;
                                        files: number;
                                        code: string | null;
                                        skipped?: Record<string, number>;
                                      }>("connectors", { action: "sync", connection_id: c.id });
                                      return r.status === "skipped"
                                        ? (ERROR_TEXT[r.code ?? ""] ?? "Nothing to sync yet.")
                                        : `${r.files} new file${r.files === 1 ? "" : "s"} received.${skippedText(r.skipped) ? ` ${skippedText(r.skipped)}.` : ""}`;
                                    })
                                  }
                                >
                                  Sync now
                                </Button>
                              )}
                              {c.status !== "disconnected" && (
                                <Button
                                  variant="ghost"
                                  loading={busy === `dis:${c.id}`}
                                  onClick={() =>
                                    confirm(
                                      "Disconnect this feed? Files already received stay in your Upload center.",
                                    ) &&
                                    run(`dis:${c.id}`, async () => {
                                      await rpc("connection_disconnect", { p_id: c.id });
                                      return "Disconnected.";
                                    })
                                  }
                                >
                                  Disconnect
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
            )
          }
        </Loadable>
      </Card>

      <Card
        title="Drop folder"
        subtitle="One private folder for your practice. New 835 and 837 files are pulled automatically once it's set up."
      >
        {find("sftp") ? (
          <p className="text-sm">
            Your folder is ready. Our team will send you the folder sign-in details separately; they
            are never shown here.
          </p>
        ) : (
          <p className="text-sm">
            <strong>Coming soon</strong> – ask your REVCONTROL contact. We'll send your folder sign-in
            details when it's ready.
          </p>
        )}
      </Card>

      <Card
        title="Clearinghouse ERA (Availity)"
        subtitle="Request enrollment so 835 remittances arrive automatically. Until the clearinghouse approves it, this shows Pending enrollment."
      >
        {find("clearinghouse", "availity") ? (
          <p className="text-sm">
            Enrollment requested. We'll start retrieving 835 files once Availity approves it.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Contact name">
              <Input
                maxLength={80}
                value={contact.name}
                onChange={(e) => setContact({ ...contact, name: e.target.value })}
              />
            </Field>
            <Field label="Contact email">
              <Input
                type="email"
                maxLength={120}
                value={contact.email}
                onChange={(e) => setContact({ ...contact, email: e.target.value })}
              />
            </Field>
            <Field label="Payers to enroll" hint="Payer names only">
              <Input
                maxLength={300}
                value={contact.payers}
                onChange={(e) => setContact({ ...contact, payers: e.target.value })}
              />
            </Field>
            <div className="sm:col-span-3">
              <Button
                disabled={!contact.name.trim() || !/^\S+@\S+\.\S+$/.test(contact.email)}
                hint={!contact.name.trim() ? "Enter a contact name" : "Enter a valid email"}
                loading={busy === "req:clearinghouse:availity"}
                onClick={() =>
                  request("clearinghouse", "availity", {
                    contact_name: contact.name.trim(),
                    contact_email: contact.email.trim(),
                    payers: contact.payers.trim(),
                  })
                }
              >
                Request enrollment
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card
        title="EHR connection (SMART on FHIR)"
        subtitle="Read-only access. Available once our partner registration with your EHR vendor is approved."
      >
        <div className="flex flex-wrap gap-2">
          {Object.entries(FHIR_VENDORS).map(([v, name]) =>
            find("fhir", v) ? (
              <Badge key={v} tone="amber">
                {name}: Pending partner approval
              </Badge>
            ) : (
              <Badge key={v}>{name}: Coming soon – ask your REVCONTROL contact</Badge>
            ),
          )}
        </div>
        <p className="mt-3 text-xs">
          Read-only scopes requested: patients, encounters, claims, explanation of benefits and
          coverage. REVCONTROL never writes to your EHR.
        </p>
      </Card>
    </div>
  );
}

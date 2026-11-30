import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { ensureStepUp } from "@/lib/security-client";
import {
  Alert,
  Button,
  Checkbox,
  Field,
  Input,
  Loadable,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui";
import {
  PRODUCT_FLAGS,
  productFlagDefaultOn,
  type FeatureFlag,
  type Incident,
} from "@/lib/product-operations";
function FlagEditor({ value, reload }: { value: FeatureFlag; reload: () => void }) {
  const [reason, setReason] = useState("");
  const [enabled, setEnabled] = useState(value.enabled),
    [rollout, setRollout] = useState(value.rollout_percent),
    [allow, setAllow] = useState(value.organization_allow_list.join("\n")),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const ids = allow.split(/[\s,]+/).filter(Boolean);
      if (
        ids.some(
          (id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),
        )
      )
        throw new Error("Use valid organization IDs.");
      if (!reason.trim()) throw new Error("Enter a reason for this change.");
      await ensureStepUp({ authenticatorOnly: true });
      await rpc("admin_save_feature_flag_reviewed", {
        p_flag: value.flag,
        p_enabled: enabled,
        p_rollout: rollout,
        p_allow: ids,
        p_reason: reason.trim(),
      });
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 border-b border-line py-5">
      <h2 className="text-base font-semibold">{value.flag.replaceAll("_", " ")}</h2>
      <div className="grid gap-4 md:grid-cols-3">
        <Checkbox
          label="Enabled"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        <Field label="Rollout %">
          <Input
            type="number"
            min={0}
            max={100}
            value={rollout}
            onChange={(e) => setRollout(Number(e.target.value))}
          />
        </Field>
        <Field
          label="Organization allow-list"
          hint="Enabled + 0% restricts access to listed organizations."
        >
          <Textarea rows={2} value={allow} onChange={(e) => setAllow(e.target.value)} />
        </Field>
      </div>
      <Field label="Reason" hint="No patient information or secrets.">
        <Input maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <Button
        variant="secondary"
        loading={busy}
        onClick={save}
        disabled={!Number.isInteger(rollout) || rollout < 0 || rollout > 100}
        hint="Rollout must be a whole number 0–100"
      >
        Verify & save
      </Button>
      {error && <Alert kind="error">{error}</Alert>}
    </div>
  );
}
export default function ProductOperations() {
  const [tab, setTab] = useState("flags"),
    [kind, setKind] = useState("incident"),
    [component, setComponent] = useState("platform"),
    [status, setStatus] = useState("investigating"),
    [version, setVersion] = useState(""),
    [title, setTitle] = useState(""),
    [body, setBody] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<string | null>(null);
  const flags = useAsync(async () => {
    const { data, error } = await supabase.from("feature_flags").select("*");
    if (error) throw error;
    return data as FeatureFlag[];
  }, []);
  const incidents = useAsync(async () => {
    const { data, error } = await supabase
      .from("status_incidents")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return data as Incident[];
  }, []);
  const post = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await ensureStepUp();
      await rpc("admin_post_product_note", {
        p_kind: kind,
        p_data: kind === "incident" ? { component, status, note: body } : { version, title, body },
      });
      setBody("");
      setMessage("Posted.");
      incidents.reload(true);
    } catch {
      setMessage("Could not post. Check the flag and verify your identity.");
    } finally {
      setBusy(false);
    }
  };
  const resolve = async (i: Incident) => {
    try {
      await ensureStepUp();
      await rpc("admin_post_product_note", {
        p_kind: "incident",
        p_data: { id: i.id, note: i.note, status: "resolved" },
      });
      incidents.reload(true);
    } catch {
      setMessage("Could not resolve incident.");
    }
  };
  return (
    <div>
      <PageHeader title="Product operations" />
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          ["flags", "Feature flags"],
          ["notes", "Incident & release notes"],
          ["billing", "Billing"],
        ].map(([id, label]) => (
          <Button key={id} variant="secondary" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>
      {tab === "flags" && (
        <Loadable state={flags}>
          {(rows) => (
            <>
              {PRODUCT_FLAGS.map((name) => (
                <FlagEditor
                  key={name + JSON.stringify(rows.find((f) => f.flag === name))}
                  value={
                    rows.find((f) => f.flag === name) ?? {
                      flag: name,
                      enabled: productFlagDefaultOn(name),
                      rollout_percent: productFlagDefaultOn(name) ? 100 : 0,
                      organization_allow_list: [],
                    }
                  }
                  reload={() => flags.reload(true)}
                />
              ))}
            </>
          )}
        </Loadable>
      )}
      {tab === "billing" && (
        <Alert title="Stripe not activated">
          Checkout, invoices and customer portal are unavailable. Existing practice access has not
          changed.
        </Alert>
      )}
      {tab === "notes" && (
        <div className="space-y-5">
          <Alert kind="warning">
            Incident notes are public. Do not include patient or practice details.
          </Alert>
          <Field label="Note type">
            <Select
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              options={[
                ["incident", "Incident"],
                ["release", "Release note"],
              ]}
            />
          </Field>
          {kind === "incident" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Component">
                <Select
                  value={component}
                  onChange={(e) => setComponent(e.target.value)}
                  options={["platform", "database", "storage", "ai", "email", "queue", "crm"]}
                />
              </Field>
              <Field label="Status">
                <Select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  options={["investigating", "monitoring", "resolved"]}
                />
              </Field>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Version">
                <Input
                  value={version}
                  maxLength={50}
                  onChange={(e) => setVersion(e.target.value)}
                />
              </Field>
              <Field label="Title">
                <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
              </Field>
            </div>
          )}
          <Field label="Note">
            <Textarea
              rows={5}
              maxLength={kind === "incident" ? 2000 : 4000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </Field>
          <Button
            onClick={post}
            loading={busy}
            disabled={!body.trim() || (kind === "release" && (!version.trim() || !title.trim()))}
            hint={!body.trim() ? "Write the note first" : "Enter a version and title"}
          >
            Verify & post
          </Button>
          {message && <Alert>{message}</Alert>}
          <Loadable state={incidents}>
            {(rows) => (
              rows.length === 0 ? (
                <p className="text-sm text-ink-muted">No status incidents recorded.</p>
              ) : (
                <ul className="space-y-4">
                  {rows.map((i) => (
                  <li key={i.id} className="border-b border-line pb-4">
                    <strong>
                      {i.component} · {i.status}
                    </strong>
                    <p className="my-2 break-words">{i.note}</p>
                    {i.status !== "resolved" && (
                      <Button variant="secondary" onClick={() => resolve(i)}>
                        Resolve
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              )
            )}
          </Loadable>
        </div>
      )}
    </div>
  );
}

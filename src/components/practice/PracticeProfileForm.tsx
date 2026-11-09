import { useState } from "react";
import { validNpi, NPI_ERROR } from "@/lib/npi";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { PM_SYSTEMS, SPECIALTIES, TIMEZONES } from "@/lib/constants";
import { Alert, Button, Field, Input, Loadable, Select } from "@/components/ui";

type Org = {
  id: string;
  name: string;
  specialty: string | null;
  group_npi: string | null;
  tax_id_last4: string | null;
  pm_system: string | null;
  timezone: string | null;
};

export function PracticeProfileForm({ onSaved }: { onSaved?: () => void }) {
  const { ctx } = useAuth();
  const owner = ctx?.role === "practice_owner";
  const state = useAsync(async () => {
    const { data, error } = await supabase
      .from("organizations")
      .select("id,name,specialty,group_npi,tax_id_last4,pm_system,timezone")
      .eq("id", ctx!.org_id)
      .single();
    if (error) throw error;
    return data as Org;
  }, [ctx?.org_id]);
  const [form, setForm] = useState<Org | null>(null);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const f = form ?? state.data;
  const save = async () => {
    if (!f) return;
    if (f.group_npi && !validNpi(f.group_npi)) return setMsg({ kind: "error", text: NPI_ERROR });
    setBusy(true);
    setMsg(null);
    try {
      await rpc("update_practice_profile", {
        p_group_npi: f.group_npi || null,
        p_tax_id_last4: f.tax_id_last4 || null,
        p_specialty: f.specialty,
        p_pm_system: f.pm_system,
        p_timezone: f.timezone,
      });
      setMsg({ kind: "success", text: "Practice profile saved." });
      onSaved?.();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Loadable state={state}>
      {() =>
        f && (
          <div className="space-y-4">
            {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Practice name">
                <Input value={f.name} disabled />
              </Field>
              <Field
                label="Group NPI"
                required
                hint="10 digits (type 2 organization NPI)"
                error={f.group_npi && !validNpi(f.group_npi) ? NPI_ERROR : undefined}
              >
                <Input
                  value={f.group_npi ?? ""}
                  disabled={!owner}
                  maxLength={10}
                  onChange={(e) => setForm({ ...f, group_npi: e.target.value.replace(/\D/g, "") })}
                />
              </Field>
              <Field label="Tax ID (last 4 digits)" required>
                <Input
                  value={f.tax_id_last4 ?? ""}
                  disabled={!owner}
                  maxLength={4}
                  onChange={(e) =>
                    setForm({ ...f, tax_id_last4: e.target.value.replace(/\D/g, "") })
                  }
                />
              </Field>
              <Field label="Specialty">
                <Select
                  value={f.specialty ?? ""}
                  disabled={!owner}
                  onChange={(e) => setForm({ ...f, specialty: e.target.value })}
                  options={SPECIALTIES}
                />
              </Field>
              <Field label="PM / EHR system">
                <Select
                  value={f.pm_system ?? ""}
                  disabled={!owner}
                  onChange={(e) => setForm({ ...f, pm_system: e.target.value })}
                  options={PM_SYSTEMS}
                  placeholder="Choose"
                />
              </Field>
              <Field label="Time zone">
                <Select
                  value={f.timezone ?? "America/New_York"}
                  disabled={!owner}
                  onChange={(e) => setForm({ ...f, timezone: e.target.value })}
                  options={TIMEZONES}
                />
              </Field>
            </div>
            {owner && (
              <Button onClick={save} loading={busy}>
                Save profile
              </Button>
            )}
          </div>
        )
      }
    </Loadable>
  );
}

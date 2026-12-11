import { useEffect, useState } from "react";
import { validNpi, NPI_ERROR } from "@/lib/npi";
import { supabase } from "@/lib/supabase";
import { invoke, rpc } from "@/lib/api";
import type { RegistryPractice } from "@/lib/npi-registry";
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
  avg_patients_per_month?: number | null;
  avg_patients_per_year?: number | null;
};

const EXT_COLS =
  "id,name,specialty,group_npi,tax_id_last4,pm_system,timezone,avg_patients_per_month,avg_patients_per_year";
const BASE_COLS = "id,name,specialty,group_npi,tax_id_last4,pm_system,timezone";

export function parseOptionalNonNegInt(raw: string): { value: number | null; error?: string } {
  const s = raw.trim();
  if (!s) return { value: null };
  if (!/^\d+$/.test(s)) return { value: null, error: "Enter a whole number (0 or more)." };
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < 0 || n > 10_000_000) {
    return { value: null, error: "Enter a number between 0 and 10,000,000." };
  }
  return { value: n };
}

export function PracticeProfileForm({ onSaved, volumeOnly = false }: { onSaved?: () => void; volumeOnly?: boolean }) {
  const { ctx } = useAuth();
  const owner = ctx?.role === "practice_owner";
  const state = useAsync(async () => {
    if (!ctx?.org_id) throw new Error("Please sign in again.");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let res = await (supabase as any)
      .from("organizations")
      .select(EXT_COLS)
      .eq("id", ctx?.org_id ?? "")
      .single();
    if (res.error?.code === "42703") {
      res = await supabase
        .from("organizations")
        .select(BASE_COLS)
        .eq("id", ctx?.org_id ?? "")
        .single();
    }
    if (res.error) throw res.error;
    return res.data as Org;
  }, [ctx?.org_id]);
  const [form, setForm] = useState<Org | null>(null);
  const [monthText, setMonthText] = useState<string | null>(null);
  const [yearText, setYearText] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const f = form ?? state.data;
  const lookupNpi = !volumeOnly && owner && f?.group_npi && validNpi(f.group_npi) ? f.group_npi : "";
  // Registry pre-fill is a convenience: a failed or empty lookup shows nothing and never blocks saving.
  const registry = useAsync(
    () =>
      lookupNpi
        ? invoke<RegistryPractice>("npi-lookup", { npi: lookupNpi }).catch(() => null)
        : Promise.resolve(null),
    [lookupNpi],
  );
  const found = lookupNpi && registry.data?.found ? registry.data : null;
  const foundAddress = found
    ? [found.address1, found.city, [found.state, found.zip].filter(Boolean).join(" ")]
        .filter(Boolean)
        .join(", ")
    : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (found?.specialty && f && !f.specialty) setForm({ ...f, specialty: found.specialty });
  }, [found?.specialty]);
  const monthStr = monthText ?? (f?.avg_patients_per_month != null ? String(f.avg_patients_per_month) : "");
  const yearStr = yearText ?? (f?.avg_patients_per_year != null ? String(f.avg_patients_per_year) : "");
  const monthParsed = parseOptionalNonNegInt(monthStr);
  const yearParsed = parseOptionalNonNegInt(yearStr);
  const save = async () => {
    if (!f) return;
    if (f.group_npi && !validNpi(f.group_npi)) return setMsg({ kind: "error", text: NPI_ERROR });
    if (monthParsed.error) return setMsg({ kind: "error", text: `Average patients per month: ${monthParsed.error}` });
    if (yearParsed.error) return setMsg({ kind: "error", text: `Average patients per year: ${yearParsed.error}` });
    setBusy(true);
    setMsg(null);
    try {
      try {
        await rpc("update_practice_profile", {
          p_group_npi: f.group_npi || null,
          p_tax_id_last4: f.tax_id_last4 || null,
          p_specialty: f.specialty,
          p_pm_system: f.pm_system,
          p_timezone: f.timezone,
          p_avg_patients_per_month: monthParsed.value,
          p_avg_patients_per_year: yearParsed.value,
        });
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        if (!/PGRST202|Could not find the function/i.test(m)) throw e;
        await rpc("update_practice_profile", {
          p_group_npi: f.group_npi || null,
          p_tax_id_last4: f.tax_id_last4 || null,
          p_specialty: f.specialty,
          p_pm_system: f.pm_system,
          p_timezone: f.timezone,
        });
      }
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
            {found && (
              <div data-registry-match>
                <Alert kind="info">
                  Found in the national provider registry: <strong>{found.name || "your practice"}</strong>
                  {foundAddress ? `, ${foundAddress}` : ""}
                  {found.taxonomy ? ` (${found.taxonomy})` : ""}.
                  {foundAddress ? " We'll offer this address on the Locations step." : ""}
                  {found.specialty && found.specialty !== f.specialty && (
                    <span className="mt-2 block">
                      <Button
                        variant="secondary"
                        className="!px-3 !py-1"
                        onClick={() => setForm({ ...f, specialty: found.specialty })}
                      >
                        Use specialty: {found.specialty}
                      </Button>
                    </span>
                  )}
                </Alert>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              {!volumeOnly && <>
              <Field label="Practice name">
                <Input value={f.name} disabled />
              </Field>
              <Field
                label="Group NPI"
                required
                hint={
                  ctx?.is_test
                    ? "10 digits (Test org: any check-digit-valid NPI accepted; NPPES not checked)"
                    : "10 digits (type 2 organization NPI)"
                }
                error={f.group_npi && !validNpi(f.group_npi) ? NPI_ERROR : undefined}
              >
                <Input
                  value={f.group_npi ?? ""}
                  disabled={!owner}
                  maxLength={10}
                  onChange={(e) => setForm({ ...f, group_npi: e.target.value.replace(/\D/g, "") })}
                />
              </Field>
              <Field
                label="Tax ID (last 4 digits)"
                required
                hint={ctx?.is_test ? "Test org: test Tax IDs starting with 00 are allowed" : undefined}
              >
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
              </>}
              <Field
                label="Average patients per month"
                hint="Optional — kept in your practice profile only (not in the BAA)"
                error={monthParsed.error}
              >
                <Input
                  inputMode="numeric"
                  value={monthStr}
                  disabled={!owner}
                  placeholder="e.g. 450"
                  onChange={(e) => setMonthText(e.target.value.replace(/[^\d]/g, ""))}
                />
              </Field>
              <Field
                label="Average patients per year"
                hint="Optional — kept in your practice profile only (not in the BAA)"
                error={yearParsed.error}
              >
                <Input
                  inputMode="numeric"
                  value={yearStr}
                  disabled={!owner}
                  placeholder="e.g. 5400"
                  onChange={(e) => setYearText(e.target.value.replace(/[^\d]/g, ""))}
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

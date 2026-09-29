import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/lib/supabase";
import { digits, friendlyDbError } from "@/lib/onboarding";
import { ErrorMsg, Field, ReadOnlyNote, btn, btnDanger, btnOutline, inputCls } from "./ui";

type StepProps = { orgId: string; canEdit: boolean; onDone: () => void };

const SPECIALTIES = ["Dermatology", "Plastic Surgery", "Family Medicine", "Internal Medicine", "Orthopedics", "Other"];
const PM_SYSTEMS = ["ModMed", "Nextech", "eClinicalWorks", "athenahealth", "AdvancedMD", "Kareo/Tebra", "Other"];
const TIMEZONES = [
  ["America/New_York", "Eastern"],
  ["America/Chicago", "Central"],
  ["America/Denver", "Mountain"],
  ["America/Phoenix", "Arizona"],
  ["America/Los_Angeles", "Pacific"],
  ["America/Anchorage", "Alaska"],
  ["Pacific/Honolulu", "Hawaii"],
];
const POS = [
  ["11", "11 – Office"],
  ["22", "22 – Outpatient hospital"],
  ["24", "24 – ASC"],
];
const CREDENTIALS = ["MD", "DO", "PA", "NP", "Other"];
const PAYER_TYPES = [
  ["medicare", "Medicare"],
  ["medicare_advantage", "Medicare Advantage"],
  ["medicaid", "Medicaid"],
  ["medicaid_mco", "Medicaid MCO"],
  ["commercial", "Commercial"],
  ["workers_comp", "Workers' comp"],
  ["self_pay", "Self pay"],
  ["other", "Other"],
];
const US_STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");

function Footer({ onDone, canContinue = true, label = "Continue" }: { onDone: () => void; canContinue?: boolean; label?: string }) {
  return (
    <div className="flex justify-end border-t border-border pt-5">
      <button className={btn} disabled={!canContinue} onClick={onDone}>
        {label}
      </button>
    </div>
  );
}

/* ---------------- Step 1: Practice profile ---------------- */
export function ProfileStep({ orgId, canEdit, onDone }: StepProps) {
  const [f, setF] = useState({ group_npi: "", tax_id_last4: "", specialty: "", pm_system: "", timezone: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase
      .from("organizations")
      .select("*")
      .eq("id", orgId)
      .maybeSingle()
      .then(({ data }) => {
        if (data)
          setF({
            group_npi: data.group_npi ?? "",
            tax_id_last4: data.tax_id_last4 ?? "",
            specialty: data.specialty ?? "",
            pm_system: data.pm_system ?? "",
            timezone: data.timezone ?? "",
          });
      });
  }, [orgId]);

  async function save() {
    setError(null);
    if (!digits(f.group_npi, 10)) return setError("Group NPI must be exactly 10 digits.");
    if (!digits(f.tax_id_last4, 4)) return setError("Tax ID last 4 must be exactly 4 digits.");
    if (!f.specialty || !f.pm_system || !f.timezone) return setError("Please fill in all fields.");
    setBusy(true);
    const { error } = await supabase.rpc("update_practice_profile", {
      p_group_npi: f.group_npi,
      p_tax_id_last4: f.tax_id_last4,
      p_specialty: f.specialty,
      p_pm_system: f.pm_system,
      p_timezone: f.timezone,
    });
    setBusy(false);
    if (error) return setError(friendlyDbError(error));
    onDone();
  }

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const d = !canEdit;
  return (
    <div className="space-y-5">
      <ReadOnlyNote show={d} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Group NPI" hint="10 digits">
          <input className={inputCls} disabled={d} inputMode="numeric" maxLength={10} value={f.group_npi} onChange={(e) => setF({ ...f, group_npi: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label="Tax ID – last 4 digits">
          <input className={inputCls} disabled={d} inputMode="numeric" maxLength={4} value={f.tax_id_last4} onChange={(e) => setF({ ...f, tax_id_last4: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label="Specialty">
          <select className={inputCls} disabled={d} value={f.specialty} onChange={set("specialty")}>
            <option value="">Choose…</option>
            {(SPECIALTIES.includes(f.specialty) || !f.specialty ? SPECIALTIES : [f.specialty, ...SPECIALTIES]).map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="PM system">
          <select className={inputCls} disabled={d} value={f.pm_system} onChange={set("pm_system")}>
            <option value="">Choose…</option>
            {(PM_SYSTEMS.includes(f.pm_system) || !f.pm_system ? PM_SYSTEMS : [f.pm_system, ...PM_SYSTEMS]).map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Time zone">
          <select className={inputCls} disabled={d} value={f.timezone} onChange={set("timezone")}>
            <option value="">Choose…</option>
            {TIMEZONES.map(([v, l]) => <option key={v} value={v}>{l} ({v})</option>)}
          </select>
        </Field>
      </div>
      <ErrorMsg msg={error} />
      {canEdit ? (
        <div className="flex justify-end border-t border-border pt-5">
          <button className={btn} disabled={busy} onClick={save}>{busy ? "Saving…" : "Save and continue"}</button>
        </div>
      ) : (
        <Footer onDone={onDone} />
      )}
    </div>
  );
}

/* ---------------- Generic row editor helpers ---------------- */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

function useRows(table: string, orgId: string, order: string) {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  async function reload() {
    const { data, error } = await supabase.from(table).select("*").eq("org_id", orgId).order(order);
    if (error) setError(friendlyDbError(error));
    else setRows(data ?? []);
    setLoading(false);
  }
  useEffect(() => {
    reload();
  }, [orgId]);
  return { rows, error, setError, loading, reload };
}

/* ---------------- Step 2: Locations ---------------- */
const emptyLoc = { name: "", address1: "", city: "", state: "", zip: "", location_npi: "", pos_default: "11" };

export function LocationsStep({ orgId, canEdit, onDone }: StepProps) {
  const { rows, error, setError, loading, reload } = useRows("locations", orgId, "name");
  const [edit, setEdit] = useState<Row | null>(null);

  async function save() {
    if (!edit) return;
    setError(null);
    if (!edit.name?.trim()) return setError("Please enter a location name.");
    if (edit.location_npi && !digits(edit.location_npi, 10)) return setError("Location NPI must be exactly 10 digits.");
    if (edit.zip && !/^\d{5}(-\d{4})?$/.test(edit.zip)) return setError("ZIP code must be 5 digits (or ZIP+4).");
    const payload = {
      org_id: orgId,
      name: edit.name.trim(),
      address1: edit.address1?.trim() || null,
      city: edit.city?.trim() || null,
      state: edit.state || null,
      zip: edit.zip?.trim() || null,
      location_npi: edit.location_npi || null,
      pos_default: edit.pos_default || "11",
    };
    const { error } = edit.id
      ? await supabase.from("locations").update(payload).eq("id", edit.id)
      : await supabase.from("locations").insert(payload);
    if (error) return setError(friendlyDbError(error));
    setEdit(null);
    reload();
  }

  async function remove(id: string) {
    if (!confirm("Delete this location?")) return;
    const { error } = await supabase.from("locations").delete().eq("id", id);
    if (error) return setError(friendlyDbError(error));
    reload();
  }

  const s = (k: string) => (e: { target: { value: string } }) => setEdit({ ...edit!, [k]: e.target.value });

  return (
    <div className="space-y-5">
      <ReadOnlyNote show={!canEdit} />
      {loading ? <p className="text-muted-foreground">Loading…</p> : rows.length === 0 && <p className="text-muted-foreground">No locations yet.</p>}
      <ul className="divide-y divide-border rounded-md border border-border">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-medium">{r.name}</p>
              <p className="text-sm text-muted-foreground">
                {[r.address1, r.city, r.state, r.zip].filter(Boolean).join(", ")} · POS {r.pos_default}
                {r.location_npi ? ` · NPI ${r.location_npi}` : ""}
              </p>
            </div>
            {canEdit && (
              <div className="flex gap-4">
                <button className="text-sm font-medium text-primary hover:underline" onClick={() => setEdit({ ...emptyLoc, ...r })}>Edit</button>
                <button className={btnDanger} onClick={() => remove(r.id!)}>Delete</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {canEdit && edit && (
        <div className="space-y-4 rounded-md border border-primary/30 p-5">
          <h3 className="text-lg font-semibold">{edit.id ? "Edit location" : "Add location"}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><input className={inputCls} maxLength={150} value={edit.name ?? ""} onChange={s("name")} /></Field>
            <Field label="Address"><input className={inputCls} maxLength={200} value={edit.address1 ?? ""} onChange={s("address1")} /></Field>
            <Field label="City"><input className={inputCls} maxLength={100} value={edit.city ?? ""} onChange={s("city")} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="State">
                <select className={inputCls} value={edit.state ?? ""} onChange={s("state")}>
                  <option value="">–</option>
                  {US_STATES.map((st) => <option key={st}>{st}</option>)}
                </select>
              </Field>
              <Field label="ZIP"><input className={inputCls} maxLength={10} value={edit.zip ?? ""} onChange={s("zip")} /></Field>
            </div>
            <Field label="Location NPI" hint="Optional, 10 digits">
              <input className={inputCls} inputMode="numeric" maxLength={10} value={edit.location_npi ?? ""} onChange={(e) => setEdit({ ...edit, location_npi: e.target.value.replace(/\D/g, "") })} />
            </Field>
            <Field label="Default place of service">
              <select className={inputCls} value={edit.pos_default ?? "11"} onChange={s("pos_default")}>
                {POS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex gap-3">
            <button className={btn} onClick={save}>Save location</button>
            <button className={btnOutline} onClick={() => setEdit(null)}>Cancel</button>
          </div>
        </div>
      )}
      <ErrorMsg msg={error} />
      {canEdit && !edit && <button className={btnOutline} onClick={() => setEdit({ ...emptyLoc })}>+ Add location</button>}
      <Footer onDone={onDone} canContinue={rows.length > 0 || !canEdit} />
    </div>
  );
}

/* ---------------- Step 3: Providers ---------------- */
const emptyProv = { full_name: "", npi: "", specialty: "", credential: "MD" };

export function ProvidersStep({ orgId, canEdit, onDone }: StepProps) {
  const { rows, error, setError, loading, reload } = useRows("providers", orgId, "full_name");
  const [locations, setLocations] = useState<Row[]>([]);
  const [links, setLinks] = useState<{ provider_id: string; location_id: string }[]>([]);
  const [edit, setEdit] = useState<(Row & { locIds: string[] }) | null>(null);

  async function loadLinks() {
    const { data: locs, error: le } = await supabase.from("locations").select("id, name").eq("org_id", orgId).order("name");
    if (le) return setError(friendlyDbError(le));
    setLocations(locs ?? []);
    const ids = (locs ?? []).map((l) => l.id);
    if (!ids.length) return setLinks([]);
    const { data, error } = await supabase.from("provider_locations").select("provider_id, location_id").in("location_id", ids);
    if (error) return setError(friendlyDbError(error));
    setLinks(data ?? []);
  }
  useEffect(() => {
    loadLinks();
  }, [orgId]);

  async function save() {
    if (!edit) return;
    setError(null);
    if (!edit.full_name?.trim()) return setError("Please enter the provider's full name.");
    if (!digits(edit.npi ?? "", 10)) return setError("Provider NPI must be exactly 10 digits.");
    const payload = {
      org_id: orgId,
      full_name: edit.full_name.trim(),
      npi: edit.npi,
      specialty: edit.specialty?.trim() || null,
      credential: edit.credential || null,
    };
    let providerId = edit.id;
    if (providerId) {
      const { error } = await supabase.from("providers").update(payload).eq("id", providerId);
      if (error) return setError(friendlyDbError(error));
    } else {
      const { data, error } = await supabase.from("providers").insert(payload).select("id").single();
      if (error) return setError(friendlyDbError(error));
      providerId = data.id;
    }
    const current = links.filter((l) => l.provider_id === providerId).map((l) => l.location_id);
    const toAdd = edit.locIds.filter((id: string) => !current.includes(id));
    const toRemove = current.filter((id) => !edit.locIds.includes(id));
    if (toAdd.length) {
      const { error } = await supabase.from("provider_locations").insert(toAdd.map((location_id: string) => ({ provider_id: providerId, location_id })));
      if (error) return setError(friendlyDbError(error));
    }
    if (toRemove.length) {
      const { error } = await supabase.from("provider_locations").delete().eq("provider_id", providerId!).in("location_id", toRemove);
      if (error) return setError(friendlyDbError(error));
    }
    setEdit(null);
    reload();
    loadLinks();
  }

  async function remove(id: string) {
    if (!confirm("Delete this provider?")) return;
    const { error: le } = await supabase.from("provider_locations").delete().eq("provider_id", id);
    if (le) return setError(friendlyDbError(le));
    const { error } = await supabase.from("providers").delete().eq("id", id);
    if (error) return setError(friendlyDbError(error));
    reload();
    loadLinks();
  }

  const locName = (id: string) => locations.find((l) => l.id === id)?.name ?? "";
  const s = (k: string) => (e: { target: { value: string } }) => setEdit({ ...edit!, [k]: e.target.value });

  return (
    <div className="space-y-5">
      <ReadOnlyNote show={!canEdit} />
      {loading ? <p className="text-muted-foreground">Loading…</p> : rows.length === 0 && <p className="text-muted-foreground">No providers yet.</p>}
      <ul className="divide-y divide-border rounded-md border border-border">
        {rows.map((r) => {
          const locIds = links.filter((l) => l.provider_id === r.id).map((l) => l.location_id);
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium">{r.full_name}{r.credential ? `, ${r.credential}` : ""}</p>
                <p className="text-sm text-muted-foreground">
                  NPI {r.npi}{r.specialty ? ` · ${r.specialty}` : ""} · {locIds.length ? locIds.map(locName).join(", ") : "No locations"}
                </p>
              </div>
              {canEdit && (
                <div className="flex gap-4">
                  <button className="text-sm font-medium text-primary hover:underline" onClick={() => setEdit({ ...emptyProv, ...r, locIds })}>Edit</button>
                  <button className={btnDanger} onClick={() => remove(r.id!)}>Delete</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {canEdit && edit && (
        <div className="space-y-4 rounded-md border border-primary/30 p-5">
          <h3 className="text-lg font-semibold">{edit.id ? "Edit provider" : "Add provider"}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name"><input className={inputCls} maxLength={120} value={edit.full_name ?? ""} onChange={s("full_name")} /></Field>
            <Field label="NPI" hint="10 digits">
              <input className={inputCls} inputMode="numeric" maxLength={10} value={edit.npi ?? ""} onChange={(e) => setEdit({ ...edit, npi: e.target.value.replace(/\D/g, "") })} />
            </Field>
            <Field label="Specialty"><input className={inputCls} maxLength={100} value={edit.specialty ?? ""} onChange={s("specialty")} /></Field>
            <Field label="Credential">
              <select className={inputCls} value={edit.credential ?? ""} onChange={s("credential")}>
                {CREDENTIALS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Works at</legend>
            {locations.length === 0 && <p className="text-sm text-muted-foreground">Add a location first to link providers.</p>}
            <div className="flex flex-wrap gap-4">
              {locations.map((l) => (
                <label key={l.id} className="flex items-center gap-2 text-base">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={edit.locIds.includes(l.id!)}
                    onChange={(e) =>
                      setEdit({ ...edit, locIds: e.target.checked ? [...edit.locIds, l.id!] : edit.locIds.filter((x: string) => x !== l.id) })
                    }
                  />
                  {l.name}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex gap-3">
            <button className={btn} onClick={save}>Save provider</button>
            <button className={btnOutline} onClick={() => setEdit(null)}>Cancel</button>
          </div>
        </div>
      )}
      <ErrorMsg msg={error} />
      {canEdit && !edit && <button className={btnOutline} onClick={() => setEdit({ ...emptyProv, locIds: [] })}>+ Add provider</button>}
      <Footer onDone={onDone} canContinue={rows.length > 0 || !canEdit} />
    </div>
  );
}

/* ---------------- Step 4: Payers ---------------- */
export function PayersStep({ orgId, canEdit, onDone }: StepProps) {
  const { rows, error, setError, loading, reload } = useRows("payers", orgId, "name");
  const [name, setName] = useState("");
  const [type, setType] = useState("commercial");

  async function add() {
    setError(null);
    if (!name.trim()) return setError("Please enter the payer name.");
    const { error } = await supabase.from("payers").insert({ org_id: orgId, name: name.trim(), payer_type: type });
    if (error) return setError(friendlyDbError(error));
    setName("");
    reload();
  }

  const typeLabel = (v: string) => PAYER_TYPES.find(([k]) => k === v)?.[1] ?? v;

  return (
    <div className="space-y-5">
      <ReadOnlyNote show={!canEdit} />
      {loading ? <p className="text-muted-foreground">Loading…</p> : rows.length === 0 && <p className="text-muted-foreground">No payers yet.</p>}
      <ul className="divide-y divide-border rounded-md border border-border">
        {rows.map((r) => (
          <li key={r.id} className="flex justify-between px-4 py-3">
            <span className="font-medium">{r.name}</span>
            <span className="text-sm text-muted-foreground">{typeLabel(r.payer_type)}</span>
          </li>
        ))}
      </ul>
      {canEdit && (
        <div className="grid items-end gap-4 sm:grid-cols-[1fr_220px_auto]">
          <Field label="Payer name"><input className={inputCls} maxLength={150} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Blue Cross Blue Shield" /></Field>
          <Field label="Type">
            <select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
              {PAYER_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <button className={btnOutline} onClick={add}>+ Add payer</button>
        </div>
      )}
      <ErrorMsg msg={error} />
      <Footer onDone={onDone} canContinue={rows.length > 0 || !canEdit} />
    </div>
  );
}

/* ---------------- Step 6: Upload placeholder ---------------- */
export function UploadStep({ complete }: { complete: boolean }) {
  const [signed, setSigned] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    supabase.rpc("has_signed_baa").then(({ data, error }) => {
      if (error) setError(friendlyDbError(error));
      setSigned(Boolean(data));
    });
  }, []);

  if (signed === null) return <p className="text-muted-foreground">Loading…</p>;
  return (
    <div className="space-y-5">
      <ErrorMsg msg={error} />
      {signed ? (
        <div className="rounded-lg border border-dashed border-primary/40 bg-primary/5 p-10 text-center">
          <p className="text-xl font-semibold">Upload your billing reports</p>
          <p className="mt-2 text-muted-foreground">Send us your reports so we can start your audit.</p>
          <Link to="/app/upload" className={`${btn} mt-5`}>Open upload center</Link>
        </div>
      ) : (
        <div className="flex flex-col items-center rounded-lg border border-border bg-muted p-10 text-center">
          <Lock className="h-10 w-10 text-muted-foreground" aria-hidden />
          <p className="mt-3 text-lg font-semibold">Please sign the BAA before uploading any files</p>
        </div>
      )}
      <div className="flex items-center justify-end gap-4 border-t border-border pt-5">
        {!complete && <p className="text-sm text-muted-foreground">Finish steps 1–5 to open your dashboard.</p>}
        <Link to="/app" className={btn} aria-disabled={!complete} onClick={(e) => { if (!complete) e.preventDefault(); }} style={complete ? undefined : { opacity: 0.5, pointerEvents: "none" }}>
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}

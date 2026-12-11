import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { SPECIALTIES } from "@/lib/constants";
import { validNpi } from "@/lib/npi";
import { IS_PRODUCTION } from "@/lib/app-env";
import { NPI_DUPLICATE, TEST_NPIS } from "@/lib/data-quality";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Field,
  Input,
  Loadable,
  Modal,
  Select,
  Table,
} from "@/components/ui";

type Provider = {
  id?: string;
  full_name: string;
  npi: string | null;
  specialty: string | null;
  credential: string | null;
  active: boolean;
  is_billing?: boolean;
  /** "claim_file" when added automatically from an 837 (migration 0192). */
  source?: string | null;
  reviewed_at?: string | null;
  locations?: string[];
};

/** NPI check digit (Luhn with the 80840 prefix). */
export { validNpi };

/** Client-side NPI rule (the database enforces the same rule). */
export function npiProblem(
  npi: string | null,
  isBilling: boolean,
  others: { npi: string | null; active: boolean; full_name?: string | null }[],
): { error?: string; warning?: string } {
  const v = (npi ?? "").trim();
  if (!v) return isBilling ? { error: "An NPI is required for every billing provider." } : {};
  if (!/^\d{10}$/.test(v)) return { error: "NPI must be 10 digits." };
  const dup = others.find((o) => o.active && o.npi === v);
  if (dup) {
    const existing = dup.full_name?.trim();
    return {
      error: existing ? `This NPI is already assigned to ${existing}.` : `${NPI_DUPLICATE}.`,
    };
  }
  if (!validNpi(v)) {
    if (!IS_PRODUCTION && TEST_NPIS.includes(v))
      return { warning: "This is a known test NPI. It is accepted on staging only." };
    return { error: "Enter a valid 10-digit NPI (the check digit doesn't match)." };
  }
  return {};
}

const PROVIDER_COLS = "id,full_name,npi,specialty,credential,active,is_billing";
/** Providers with the claim-file review columns; plain columns while migration 0192 is not applied. */
async function loadProviders(orgId: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const table = () => (supabase as any).from("providers");
  const res = await table()
    .select(`${PROVIDER_COLS},source,reviewed_at`)
    .eq("org_id", orgId)
    .order("full_name");
  return res.error?.code === "42703"
    ? table().select(PROVIDER_COLS).eq("org_id", orgId).order("full_name")
    : res;
}
export const needsReview = (p: { source?: string | null; reviewed_at?: string | null }) =>
  p.source === "claim_file" && !p.reviewed_at;

export function ProvidersEditor({
  onChange,
  prefill,
}: {
  onChange?: () => void;
  prefill?: { npi: string; name: string } | null;
}) {
  const { ctx } = useAuth();
  const owner = ctx?.role === "practice_owner";
  const state = useAsync(async () => {
    const [p, l, pl] = await Promise.all([
      loadProviders(ctx!.org_id),
      supabase.from("locations").select("id,name").eq("org_id", ctx!.org_id).order("name"),
      supabase.from("provider_locations").select("provider_id,location_id"),
    ]);
    if (p.error) throw p.error;
    const links = (pl.data ?? []) as { provider_id: string; location_id: string }[];
    return {
      providers: (p.data as Provider[]).map((x) => ({
        ...x,
        locations: links.filter((k) => k.provider_id === x.id).map((k) => k.location_id),
      })),
      locations: (l.data ?? []) as { id: string; name: string }[],
    };
  }, [ctx?.org_id]);
  const [edit, setEdit] = useState<Provider | null>(
    prefill
      ? {
          full_name: prefill.name,
          npi: prefill.npi,
          specialty: "Dermatology",
          credential: "",
          active: true,
          locations: [],
        }
      : null,
  );
  const [err, setErr] = useState<string | null>(null);
  const [npiErr, setNpiErr] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const openEdit = (provider: Provider | null) => {
    setErr(null);
    setNpiErr(null);
    setEdit(provider);
  };
  const others = (state.data?.providers ?? []).filter((p) => p.id !== edit?.id);
  const liveDuplicateErr = (() => {
    const digits = (edit?.npi ?? "").trim();
    if (!edit || !/^\d{10}$/.test(digits)) return null;
    const dup = others.find((o) => o.active && o.npi === digits);
    if (!dup) return null;
    const existing = dup.full_name?.trim();
    return existing ? `This NPI is already assigned to ${existing}.` : `${NPI_DUPLICATE}.`;
  })();
  const shownNpiErr = npiErr ?? liveDuplicateErr;

  const save = async () => {
    if (!edit) return;
    setErr(null);
    setNpiErr(null);
    if (!edit.full_name.trim()) return setErr("Name is required.");
    const check = npiProblem(edit.npi, edit.is_billing !== false, others);
    if (check.error) return setNpiErr(check.error);
    setWarn(check.warning ?? null);
    const { locations, ...row } = edit;
    if (needsReview(row)) row.reviewed_at = new Date().toISOString(); // saving an auto-added provider confirms it
    const res = edit.id
      ? await supabase
          .from("providers")
          .update({ ...row, org_id: ctx!.org_id })
          .eq("id", edit.id)
          .select("id")
          .single()
      : await supabase
          .from("providers")
          .insert({ ...row, org_id: ctx!.org_id })
          .select("id")
          .single();
    if (res.error) {
      if (/already added/i.test(res.error.message)) {
        const digits = (edit.npi ?? "").trim();
        const existing = others.find((o) => o.active && o.npi === digits)?.full_name?.trim();
        return setNpiErr(
          existing ? `This NPI is already assigned to ${existing}.` : `${NPI_DUPLICATE}.`,
        );
      }
      return setErr(errorText(res.error));
    }
    const id = (res.data as { id: string }).id;
    await supabase.from("provider_locations").delete().eq("provider_id", id);
    if (locations?.length) {
      const r2 = await supabase
        .from("provider_locations")
        .insert(locations.map((l) => ({ provider_id: id, location_id: l })));
      if (r2.error) return setErr(errorText(r2.error));
    }
    openEdit(null);
    state.reload(true);
    onChange?.();
  };
  const markReviewed = async (id: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from("providers")
      .update({ reviewed_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return setWarn(errorText(error));
    state.reload(true);
    onChange?.();
  };
  return (
    <div>
      {warn && (
        <div className="mb-3">
          <Alert kind="warning">{warn}</Alert>
        </div>
      )}
      <Loadable state={state}>
        {({ providers, locations }) => (
          <>
            <Table
              rows={providers}
              rowKey={(r) => r.id!}
              empty="No providers yet."
              columns={[
                {
                  key: "full_name",
                  header: "Name",
                  className: "whitespace-nowrap",
                  render: (r) => (
                    <>
                      {r.full_name}
                      {r.source === "claim_file" && (
                        <>
                          {" "}
                          <Badge tone="gray">From claim file</Badge>
                        </>
                      )}
                    </>
                  ),
                },
                {
                  key: "credential",
                  header: "Credential",
                  className: "whitespace-nowrap",
                  render: (r) => r.credential?.trim() || "-",
                },
                { key: "npi", header: "NPI", className: "whitespace-nowrap" },
                { key: "specialty", header: "Specialty", className: "whitespace-nowrap" },
                {
                  key: "is_billing",
                  header: "Billing provider",
                  className: "whitespace-nowrap",
                  render: (r) => (r.is_billing === false ? "No" : "Yes"),
                },
                {
                  key: "loc",
                  header: "Locations",
                  render: (r) =>
                    r.locations
                      ?.map((l) => locations.find((x) => x.id === l)?.name)
                      .filter(Boolean)
                      .join(", ") || "-",
                },
                {
                  key: "active",
                  header: "Status",
                  render: (r) => (
                    <Badge tone={r.active ? "green" : "gray"}>
                      {r.active ? "Active" : "Inactive"}
                    </Badge>
                  ),
                },
                ...(owner
                  ? [
                      {
                        key: "e",
                        header: "",
                        render: (r: Provider) => (
                          <div className="flex gap-2">
                            {needsReview(r) && (
                              <Button
                                variant="ghost"
                                className="!px-2 !py-1"
                                onClick={() => markReviewed(r.id!)}
                              >
                                Looks right
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              className="!px-2 !py-1"
                              onClick={() => openEdit(r)}
                            >
                              Edit
                            </Button>
                          </div>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
            {owner && (
              <Button
                variant="secondary"
                className="mt-3"
                onClick={() =>
                  openEdit({
                    full_name: "",
                    npi: "",
                    specialty: "Dermatology",
                    credential: "",
                    active: true,
                    is_billing: true,
                    locations: [],
                  })
                }
              >
                Add provider
              </Button>
            )}
            <Modal
              open={!!edit}
              onClose={() => openEdit(null)}
              title={edit?.id ? "Edit provider" : "Add provider"}
              footer={
                <>
                  <Button variant="secondary" noArrow onClick={() => openEdit(null)}>
                    Cancel
                  </Button>
                  <Button onClick={save}>Save</Button>
                </>
              }
            >
              {edit && (
                <div className="space-y-3">
                  {err && <Alert kind="error">{err}</Alert>}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Full name" required>
                      <Input
                        value={edit.full_name}
                        onChange={(e) => setEdit({ ...edit, full_name: e.target.value })}
                      />
                    </Field>
                    <Field
                      label="Individual NPI"
                      required={edit.is_billing !== false}
                      hint="Used to match claims to this provider"
                      error={shownNpiErr}
                    >
                      <Input
                        value={edit.npi ?? ""}
                        maxLength={10}
                        onChange={(e) => {
                          setNpiErr(null);
                          setEdit({ ...edit, npi: e.target.value.replace(/\D/g, "") });
                        }}
                      />
                    </Field>
                    <Field label="Specialty">
                      <Select
                        value={edit.specialty ?? ""}
                        onChange={(e) => setEdit({ ...edit, specialty: e.target.value })}
                        options={SPECIALTIES}
                      />
                    </Field>
                    <Field label="Credential">
                      <Input
                        placeholder="MD, DO, PA-C, NP"
                        value={edit.credential ?? ""}
                        onChange={(e) => setEdit({ ...edit, credential: e.target.value })}
                      />
                    </Field>
                  </div>
                  <Checkbox
                    label="Billing provider (claims are billed under this NPI)"
                    checked={edit.is_billing !== false}
                    onChange={(e) => setEdit({ ...edit, is_billing: e.target.checked })}
                  />
                  {locations.length > 0 && (
                    <div>
                      <div className="label">Locations served</div>
                      <div className="mt-1 flex flex-col items-start gap-1">
                        {locations.map((l) => (
                          <Checkbox
                            key={l.id}
                            label={l.name}
                            checked={!!edit.locations?.includes(l.id)}
                            onChange={(e) =>
                              setEdit({
                                ...edit,
                                locations: e.target.checked
                                  ? [...(edit.locations ?? []), l.id]
                                  : (edit.locations ?? []).filter((x) => x !== l.id),
                              })
                            }
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  <Checkbox
                    label="Active"
                    checked={edit.active}
                    onChange={(e) => setEdit({ ...edit, active: e.target.checked })}
                  />
                </div>
              )}
            </Modal>
          </>
        )}
      </Loadable>
    </div>
  );
}

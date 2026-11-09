import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { POS_CODES, US_STATES } from "@/lib/constants";
import { Alert, Button, Field, Input, Loadable, Modal, Select, Table } from "@/components/ui";

export type Location = {
  id?: string;
  org_id?: string;
  name: string | null;
  address1: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  location_npi: string | null;
  pos_default: string | null;
  mpfs_locality: string | null;
};
const EMPTY: Location = {
  name: "",
  address1: "",
  city: "",
  state: "",
  zip: "",
  location_npi: "",
  pos_default: "11",
  mpfs_locality: "",
};

export function LocationsEditor({ onChange }: { onChange?: () => void }) {
  const { ctx } = useAuth();
  const owner = ctx?.role === "practice_owner";
  const state = useAsync(async () => {
    const { data, error } = await supabase
      .from("locations")
      .select("*")
      .eq("org_id", ctx!.org_id)
      .order("name");
    if (error) throw error;
    return data as Location[];
  }, [ctx?.org_id]);
  const [edit, setEdit] = useState<Location | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    if (!edit) return;
    if (edit.location_npi && !/^\d{10}$/.test(edit.location_npi))
      return setErr("Location NPI must be 10 digits.");
    const row = { ...edit, org_id: ctx!.org_id };
    const { error } = edit.id
      ? await supabase.from("locations").update(row).eq("id", edit.id)
      : await supabase.from("locations").insert(row);
    if (error) return setErr(errorText(error));
    setEdit(null);
    setErr(null);
    state.reload(true);
    onChange?.();
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from("locations").delete().eq("id", id);
    if (error) setErr(errorText(error));
    else {
      state.reload(true);
      onChange?.();
    }
  };
  return (
    <div>
      {err && !edit && (
        <div className="mb-3">
          <Alert kind="error">{err}</Alert>
        </div>
      )}
      <Loadable state={state}>
        {(rows) => (
          <Table
            rows={rows}
            rowKey={(r) => r.id!}
            empty="No locations yet."
            columns={[
              { key: "name", header: "Name" },
              {
                key: "address",
                header: "Address",
                render: (r) => [r.address1, r.city, r.state, r.zip].filter(Boolean).join(", "),
              },
              { key: "pos_default", header: "Place of service" },
              { key: "location_npi", header: "NPI" },
              ...(owner
                ? [
                    {
                      key: "a",
                      header: "",
                      render: (r: Location) => (
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            className="!px-2 !py-1"
                            onClick={() => setEdit(r)}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            className="!px-2 !py-1 text-red-600"
                            onClick={() => remove(r.id!)}
                          >
                            Remove
                          </Button>
                        </div>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </Loadable>
      {owner && (
        <Button variant="secondary" className="mt-3" onClick={() => setEdit({ ...EMPTY })}>
          Add location
        </Button>
      )}
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? "Edit location" : "Add location"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button onClick={save}>Save</Button>
          </>
        }
      >
        {edit && (
          <div className="grid gap-3 sm:grid-cols-2">
            {err && (
              <div className="sm:col-span-2">
                <Alert kind="error">{err}</Alert>
              </div>
            )}
            <Field label="Location name" required>
              <Input
                value={edit.name ?? ""}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            <Field label="Place of service">
              <Select
                value={edit.pos_default ?? "11"}
                onChange={(e) => setEdit({ ...edit, pos_default: e.target.value })}
                options={POS_CODES}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Street address">
                <Input
                  value={edit.address1 ?? ""}
                  onChange={(e) => setEdit({ ...edit, address1: e.target.value })}
                />
              </Field>
            </div>
            <Field label="City">
              <Input
                value={edit.city ?? ""}
                onChange={(e) => setEdit({ ...edit, city: e.target.value })}
              />
            </Field>
            <Field label="State">
              <Select
                value={edit.state ?? ""}
                onChange={(e) => setEdit({ ...edit, state: e.target.value })}
                options={US_STATES}
                placeholder="Choose"
              />
            </Field>
            <Field label="ZIP">
              <Input
                value={edit.zip ?? ""}
                onChange={(e) => setEdit({ ...edit, zip: e.target.value })}
              />
            </Field>
            <Field label="Location NPI (optional)">
              <Input
                value={edit.location_npi ?? ""}
                maxLength={10}
                onChange={(e) =>
                  setEdit({ ...edit, location_npi: e.target.value.replace(/\D/g, "") })
                }
              />
            </Field>
            <Field label="Medicare locality (optional)" hint="Used for Medicare fee schedule rates">
              <Input
                value={edit.mpfs_locality ?? ""}
                onChange={(e) => setEdit({ ...edit, mpfs_locality: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { PAYER_TYPE_LABEL } from "@/lib/format";
import { Alert, Badge, Button, Input, Loadable, Select, Table } from "@/components/ui";

type Payer = { id: string; name: string; payer_type: string | null; confirmed: boolean | null };
const TYPES = Object.entries(PAYER_TYPE_LABEL) as [string, string][];

/** Payer list with types. New names from uploads are guessed; the practice confirms them (PRD 7 step 5). */
export function PayersEditor({ onChange }: { onChange?: () => void }) {
  const { ctx } = useAuth();
  const owner = ctx?.role === "practice_owner";
  const state = useAsync(async () => {
    const { data, error } = await supabase
      .from("payers")
      .select("id,name,payer_type,confirmed")
      .eq("org_id", ctx!.org_id)
      .order("name");
    if (error) throw error;
    return data as Payer[];
  }, [ctx?.org_id]);
  const [name, setName] = useState("");
  const [type, setType] = useState("commercial");
  const [err, setErr] = useState<string | null>(null);
  const update = async (id: string, vals: Partial<Payer>) => {
    const { error } = await supabase.from("payers").update(vals).eq("id", id);
    if (error) setErr(errorText(error));
    else {
      state.reload(true);
      onChange?.();
    }
  };
  const add = async () => {
    if (!name.trim()) return;
    const { error } = await supabase
      .from("payers")
      .insert({ org_id: ctx!.org_id, name: name.trim(), payer_type: type, confirmed: true });
    if (error) return setErr(errorText(error));
    setName("");
    state.reload(true);
    onChange?.();
  };
  return (
    <div>
      {err && (
        <div className="mb-3">
          <Alert kind="error">{err}</Alert>
        </div>
      )}
      <p className="mb-3 text-sm text-slate-500">
        Payer type must be known for at least 95% of claim dollars before the audit can run.
      </p>
      <Loadable state={state}>
        {(rows) => (
          <Table
            rows={rows}
            rowKey={(r) => r.id}
            empty="No payers yet. Add your main payers, or they will be added from your uploads."
            columns={[
              { key: "name", header: "Payer" },
              {
                key: "payer_type",
                header: "Type",
                render: (r) =>
                  owner ? (
                    <Select
                      aria-label={`Payer type for ${r.name}`}
                      value={r.payer_type ?? "other"}
                      onChange={(e) =>
                        update(r.id, { payer_type: e.target.value, confirmed: true })
                      }
                      options={TYPES}
                    />
                  ) : (
                    PAYER_TYPE_LABEL[r.payer_type ?? "other"]
                  ),
              },
              {
                key: "confirmed",
                header: "",
                render: (r) =>
                  r.confirmed ? (
                    <Badge tone="green">Confirmed</Badge>
                  ) : (
                    <span className="flex items-center gap-2">
                      <Badge tone="amber">Please confirm</Badge>
                      {owner && (
                        <Button
                          variant="ghost"
                          className="!px-2 !py-1"
                          onClick={() => update(r.id, { confirmed: true })}
                        >
                          Confirm
                        </Button>
                      )}
                    </span>
                  ),
              },
            ]}
          />
        )}
      </Loadable>
      {owner && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Input
            className="max-w-xs"
            placeholder="Payer name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        <Select
          aria-label="New payer type"
            className="max-w-[200px]"
            value={type}
            onChange={(e) => setType(e.target.value)}
            options={TYPES}
          />
          <Button variant="secondary" onClick={add}>
            Add payer
          </Button>
        </div>
      )}
    </div>
  );
}

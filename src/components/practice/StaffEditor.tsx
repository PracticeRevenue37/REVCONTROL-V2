import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { Alert, Button, Input, Loadable, Table } from "@/components/ui";

type Staff = {
  id: string;
  first_name: string;
  last_name: string;
  role: string | null;
  npi: string | null;
};

/** Staff roster for exclusion screening (PRD 7.4 item 6, 8.7). */
export function StaffEditor() {
  const { ctx } = useAuth();
  const owner = ctx?.role === "practice_owner";
  const state = useAsync(async () => {
    const { data, error } = await supabase
      .from("staff_roster")
      .select("id,first_name,last_name,role,npi")
      .eq("org_id", ctx!.org_id)
      .order("last_name");
    if (error) throw error;
    return data as Staff[];
  }, [ctx?.org_id]);
  const [f, setF] = useState({ first_name: "", last_name: "", role: "", npi: "" });
  const [err, setErr] = useState<string | null>(null);
  const add = async () => {
    if (!f.first_name.trim() || !f.last_name.trim())
      return setErr("First and last name are required.");
    if (f.npi && !/^\d{10}$/.test(f.npi)) return setErr("NPI must be 10 digits.");
    const { error } = await supabase.from("staff_roster").insert({
      org_id: ctx!.org_id,
      first_name: f.first_name.trim(),
      last_name: f.last_name.trim(),
      role: f.role || null,
      npi: f.npi || null,
    });
    if (error) return setErr(errorText(error));
    setF({ first_name: "", last_name: "", role: "", npi: "" });
    setErr(null);
    state.reload(true);
  };
  const remove = async (id: string) => {
    await supabase.from("staff_roster").delete().eq("id", id);
    state.reload(true);
  };
  return (
    <div>
      <p className="mb-3 text-sm text-slate-500">
        Everyone who works at the practice is screened against the OIG and SAM exclusion lists. You
        can also upload a roster file.
      </p>
      {err && (
        <div className="mb-3">
          <Alert kind="error">{err}</Alert>
        </div>
      )}
      <Loadable state={state}>
        {(rows) => (
          <Table
            rows={rows}
            rowKey={(r) => r.id}
            empty="No staff added yet."
            columns={[
              { key: "name", header: "Name", render: (r) => `${r.first_name} ${r.last_name}` },
              { key: "role", header: "Role" },
              { key: "npi", header: "NPI" },
              ...(owner
                ? [
                    {
                      key: "x",
                      header: "",
                      render: (r: Staff) => (
                        <Button
                          variant="ghost"
                          className="!px-2 !py-1 text-red-600"
                          onClick={() => remove(r.id)}
                        >
                          Remove
                        </Button>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </Loadable>
      {owner && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Input
            className="min-w-[140px] flex-1 sm:max-w-[180px]"
            placeholder="First name"
            value={f.first_name}
            onChange={(e) => setF({ ...f, first_name: e.target.value })}
          />
          <Input
            className="min-w-[140px] flex-1 sm:max-w-[180px]"
            placeholder="Last name"
            value={f.last_name}
            onChange={(e) => setF({ ...f, last_name: e.target.value })}
          />
          <Input
            className="min-w-[140px] flex-1 sm:max-w-[180px]"
            placeholder="Role"
            value={f.role}
            onChange={(e) => setF({ ...f, role: e.target.value })}
          />
          <Input
            className="min-w-[140px] flex-1 sm:max-w-[170px]"
            placeholder="NPI (optional)"
            value={f.npi}
            maxLength={10}
            onChange={(e) => setF({ ...f, npi: e.target.value.replace(/\D/g, "") })}
          />
          <Button variant="secondary" onClick={add}>
            Add
          </Button>
        </div>
      )}
    </div>
  );
}

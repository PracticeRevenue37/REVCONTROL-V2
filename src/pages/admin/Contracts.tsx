import { useState } from "react";
import { RequireInternal } from "@/components/layout/Guards";
import { Loadable, PageHeader, Select } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { orgOptionLabel } from "@/components/ui/TestBadge";
import { Contracts } from "@/components/contracts/Contracts";
export default function StaffContracts() {
  const [org, setOrg] = useState("");
  const orgs = useAsync(async () => {
    const r = await supabase
      .from("organizations")
      .select("id,name,is_test")
      .eq("is_internal", false)
      .order("name");
    if (r.error) throw new Error("Practices unavailable");
    return r.data;
  }, []);
  return (
    <RequireInternal roles={["admin", "coder"]}>
      <div className="space-y-5">
        <PageHeader
          title="Payer contracts"
          subtitle="Contract versions, practice benchmarks and payment variance"
        />
        <Loadable state={orgs}>
          {(list) => (
            <Select
              aria-label="Practice"
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              placeholder="Choose practice"
              options={list.map((o) => [o.id, orgOptionLabel(o)])}
            />
          )}
        </Loadable>
        {org ? (
          <Contracts key={org} orgId={org} />
        ) : (
          <p className="text-sm text-slate-500">
            Choose a practice to see its contracts, benchmarks and payment variance.
          </p>
        )}
      </div>
    </RequireInternal>
  );
}

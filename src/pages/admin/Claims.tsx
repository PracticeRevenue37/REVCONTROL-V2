import { useState } from "react";
import { RequireInternal } from "@/components/layout/Guards";
import { Loadable, PageHeader, Select } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { orgOptionLabel } from "@/components/ui/TestBadge";
import { ClaimScrubber } from "@/components/claims/ClaimScrubber";
export default function StaffClaims() {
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
      <PageHeader
        title="Claim scrubber"
        subtitle="Pre-submission corrections and documented payer policies"
      />
      <Loadable state={orgs}>
        {(list) => (
          <div className="space-y-5">
            <div className="max-w-md">
              <Select
                aria-label="Practice"
                value={org}
                onChange={(e) => setOrg(e.target.value)}
                placeholder="Choose practice"
                options={list.map((o) => [o.id, orgOptionLabel(o)])}
              />
            </div>
            {org ? (
              <ClaimScrubber key={org} orgId={org} />
            ) : (
              <p className="text-sm text-slate-500">
                Choose a practice to see its claim corrections and payer policies.
              </p>
            )}
          </div>
        )}
      </Loadable>
    </RequireInternal>
  );
}

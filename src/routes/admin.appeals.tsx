import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import { Field, Loadable, PageHeader, Select } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { orgOptionLabel } from "@/components/ui/TestBadge";
import { AppealsWorkbench } from "@/components/appeals/AppealsWorkbench";

function AdminAppeals() {
  const orgs = useAsync(async () => {
    const { data, error } = await supabase
      .from("organizations")
      .select("id,name,is_test")
      .eq("is_internal", false)
      .order("name");
    if (error) throw new Error("Could not load practices.");
    return data as { id: string; name: string; is_test: boolean | null }[];
  }, []);
  const [org, setOrg] = useState("");
  return (
    <div>
      <PageHeader
        title="Appeals"
        subtitle="Work a practice's recoverable denials: letters, statuses and outcomes."
      />
      <Loadable state={orgs}>
        {(list) => (
          <div className="space-y-4">
            <div className="max-w-md">
              <Field label="Practice">
                <Select
                  value={org}
                  onChange={(e) => setOrg(e.target.value)}
                  placeholder="Choose a practice"
                  options={list.map((o) => [o.id, orgOptionLabel(o)] as [string, string])}
                />
              </Field>
            </div>
            {org ? (
              <AppealsWorkbench key={org} orgId={org} />
            ) : (
              <p className="text-sm text-slate-500">
                Choose a practice to see its recoverable denials and appeals.
              </p>
            )}
          </div>
        )}
      </Loadable>
    </div>
  );
}

export const Route = createFileRoute("/admin/appeals")({
  head: () => ({
    meta: [
      { title: "Appeals · REVCONTROL" },
      {
        name: "description",
        content:
          "REVCONTROL: appeals workbench for Certified RCM Specialists and CPC-certified coders.",
      },
      { property: "og:title", content: "Appeals · REVCONTROL" },
      {
        property: "og:description",
        content:
          "REVCONTROL: appeals workbench for Certified RCM Specialists and CPC-certified coders.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireInternal roles={["coder", "admin"]}>
      <AdminAppeals />
    </RequireInternal>
  ),
});

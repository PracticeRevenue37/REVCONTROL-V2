import { useEffect, useState } from "react";
import { Badge } from "./Badge";
import { supabase } from "@/lib/supabase";

/** Marks a Test practice wherever practices are listed or picked. */
export function TestBadge({ show }: { show?: boolean | null }) {
  return show ? (
    <span className="ml-1 inline-flex align-middle">
      <Badge tone="amber">TEST ORGANIZATION</Badge>
    </span>
  ) : null;
}
/** Plain-text label for dropdown options, which cannot hold a badge. */
export const orgOptionLabel = (o: { name: string; is_test?: boolean | null }) =>
  o.is_test ? `${o.name} · TEST` : o.name;

/** Practice portal banner: shown only when the signed-in user's own practice is marked Test. */
export function TestOrgBanner() {
  const [isTest, setIsTest] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      const { data: orgId } = await supabase.rpc("my_org_id");
      if (!orgId) return;
      const { data } = await supabase
        .from("organizations")
        .select("is_test")
        .eq("id", orgId as string)
        .maybeSingle();
      if (live) setIsTest(!!data?.is_test);
    })();
    return () => {
      live = false;
    };
  }, []);
  if (!isTest) return null;
  return (
    <div role="status" className="mb-4">
      <Badge tone="amber">TEST ORGANIZATION</Badge>{" "}
      <span className="text-sm">Test data only — not a real practice.</span>
    </div>
  );
}

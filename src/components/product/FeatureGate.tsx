import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { ProductFlag } from "@/lib/product-operations";
export function FeatureGate({ flag, orgId, children }: { flag: ProductFlag; orgId?: string | null; children: ReactNode }) {
  const { ctx } = useAuth();
  const scope = orgId === undefined ? ctx?.org_id ?? null : orgId;
  const state = useAsync(
    () => rpc<boolean>("feature_enabled", { p_flag: flag, p_org: scope }),
    [flag, scope],
  );
  return state.data === true ? children : null;
}

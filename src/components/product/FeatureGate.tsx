import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { ProductFlag } from "@/lib/product-operations";
export function FeatureGate({ flag, children }: { flag: ProductFlag; children: ReactNode }) {
  const { ctx } = useAuth();
  const state = useAsync(
    () => rpc<boolean>("feature_enabled", { p_flag: flag, p_org: ctx?.org_id ?? null }),
    [flag, ctx?.org_id],
  );
  return state.data === true ? children : null;
}

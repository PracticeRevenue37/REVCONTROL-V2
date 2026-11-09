import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { rpc } from "@/lib/api";
import { validatedBrand } from "@/lib/enterprise";

/** Tenant accents are presentation only; the server relationship resolves the brand. */
export function PortalBrand() {
  const { ctx } = useAuth();
  useEffect(() => {
    let active = true;
    const root = document.documentElement;
    if (ctx?.org_id)
      void rpc("enterprise_brand", { p_org: ctx.org_id })
        .then((raw) => {
          const brand = validatedBrand(raw);
          if (!active || !brand) return;
          root.style.setProperty("--partner-primary", brand.primary_color);
          root.style.setProperty("--partner-accent", brand.accent_color);
          root.dataset.partnerBrand = "true";
          window.dispatchEvent(new CustomEvent("revlens-partner-brand", { detail: brand }));
        })
        .catch(() => {});
    return () => {
      active = false;
      root.style.removeProperty("--partner-primary");
      root.style.removeProperty("--partner-accent");
      delete root.dataset.partnerBrand;
      window.dispatchEvent(new CustomEvent("revlens-partner-brand", { detail: null }));
    };
  }, [ctx?.org_id]);
  return null;
}

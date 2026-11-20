import { Link } from "@/lib/router-compat";
import { Logo } from "./Logo";
import { useEffect, useState } from "react";
import { validatedBrand, type PartnerBrand } from "@/lib/enterprise";

/** REVCONTROL logo lockup (supplied mark and wordmark) shown in headers, sidebars and the footer. */
export function Brand({
  to = "/",
  size = "lg",
  ariaLabel,
}: {
  to?: string;
  light?: boolean;
  /** lg: headers/drawers, md: footer. Heights live in styles.css (.brand-logo). */
  size?: "md" | "lg" | "workspace" | "drawer";
  /** Full accessible label for the home link; defaults to "<name> home". */
  ariaLabel?: string;
}) {
  const [partner, setPartner] = useState<PartnerBrand | null>(null);
  const workspace = size === "workspace" || size === "drawer";
  useEffect(() => {
    const receive = (event: Event) => setPartner(validatedBrand((event as CustomEvent).detail));
    window.addEventListener("revlens-partner-brand", receive);
    return () => window.removeEventListener("revlens-partner-brand", receive);
  }, []);
  return (
    <Link
      to={to}
      className={workspace ? `workspace-logo workspace-logo-${size}` : "inline-flex max-w-64 items-center gap-2 no-underline"}
      aria-label={ariaLabel ?? `${partner?.name ?? "RevControl"} home`}
    >
      <Logo {...(partner ? { ...(partner.logo_data ? { src: partner.logo_data } : {}), alt: partner.name } : {})}
        size={size === "md" ? "md" : "lg"} className={workspace ? "" : `brand-logo brand-logo-${size}`} />
      {partner && <span className="truncate text-sm font-semibold">{partner.name}</span>}
    </Link>
  );
}

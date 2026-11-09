import { Link } from "@/lib/router-compat";
import revlensLogo from "@/assets/revlens-logo.png.asset.json";
import { useEffect, useState } from "react";
import { validatedBrand, type PartnerBrand } from "@/lib/enterprise";

/** REVLENS logo lockup (supplied mark and wordmark) shown in headers, sidebars and the footer. */
export function Brand({ to = "/" }: { to?: string; light?: boolean }) {
  const [partner, setPartner] = useState<PartnerBrand | null>(null);
  useEffect(() => {
    const receive = (event: Event) => setPartner(validatedBrand((event as CustomEvent).detail));
    window.addEventListener("revlens-partner-brand", receive);
    return () => window.removeEventListener("revlens-partner-brand", receive);
  }, []);
  return (
    <Link
      to={to}
      className="inline-flex max-w-48 items-center gap-2 no-underline"
      aria-label={`${partner?.name ?? "REVLENS"} — home`}
    >
      <img
        src={partner?.logo_data ?? revlensLogo.url}
        alt={partner?.name ?? "REVLENS"}
        className="h-6 max-w-32 object-contain"
      />
      {partner && <span className="truncate text-sm font-semibold">{partner.name}</span>}
    </Link>
  );
}

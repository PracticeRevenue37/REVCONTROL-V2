import { Link } from "@/lib/router-compat";
import revlensLogo from "@/assets/revlens-logo.png.asset.json";

/** REVLENS logo lockup (supplied mark and wordmark) shown in headers, sidebars and the footer. */
export function Brand({ to = "/" }: { to?: string; light?: boolean }) {
  return (
    <Link to={to} className="inline-flex items-center no-underline" aria-label="REVLENS — home">
      <img src={revlensLogo.url} alt="REVLENS" className="h-6 w-auto" />
    </Link>
  );
}

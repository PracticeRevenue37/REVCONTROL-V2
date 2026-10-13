import { Link } from "@/lib/router-compat";
import urevLogo from "@/assets/urev-logo.png";

/** UREV logo lockup (supplied mark and wordmark) shown in headers, sidebars and the footer. */
export function Brand({ to = "/" }: { to?: string; light?: boolean }) {
  return (
    <Link to={to} className="inline-flex items-center no-underline" aria-label="UREV — home">
      <img src={urevLogo} alt="UREV" className="h-6 w-auto" />
    </Link>
  );
}

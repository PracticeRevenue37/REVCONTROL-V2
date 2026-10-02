import { Link } from "@/lib/router-compat";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/constants";

/** UControl Billing wordmark: the "U" tile plus name and tagline. */
export function Brand({ to = "/", light }: { to?: string; light?: boolean }) {
  return (
    <Link to={to} className={`flex items-center gap-2.5 no-underline ${light ? "text-white" : "text-slate-900"}`}>
      <span className={`flex h-9 w-9 items-center justify-center rounded-md font-serif text-lg font-bold ${light ? "bg-white text-brand-800" : "bg-brand-800 text-white"}`}>U</span>
      <span className="leading-tight">
        <span className="block text-base font-semibold">{BRAND_NAME}</span>
        <span className={`hidden text-[11px] sm:block ${light ? "text-brand-100" : "text-slate-500"}`}>{BRAND_TAGLINE}</span>
      </span>
    </Link>
  );
}

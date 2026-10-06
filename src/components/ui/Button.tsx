import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "@/lib/router-compat";
import { Loader2 } from "lucide-react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const styles: Record<Variant, string> = {
  primary: "ui-primary liquid-glass bg-brand-700 text-white shadow-sm",
  secondary: "ui-secondary liquid-glass border border-slate-300 bg-white text-slate-700 shadow-sm",
  ghost: "ui-ghost text-slate-600",
  danger: "ui-danger bg-red-600 text-white shadow-sm",
};
const base = "ui-control inline-flex whitespace-nowrap items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 no-underline";

export function Button({ variant = "primary", loading, children, className = "", ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button {...rest} className={`${base} ${styles[variant]} ${className}`} disabled={loading || rest.disabled} aria-busy={loading || undefined}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function LinkButton({ to, variant = "primary", children, className = "" }: { to: string; variant?: Variant; children: ReactNode; className?: string }) {
  return <Link to={to} className={`${base} ${styles[variant]} ${className}`}>{children}</Link>;
}

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "@/lib/router-compat";
import { Loader2 } from "lucide-react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const styles: Record<Variant, string> = {
  primary: "ui-primary",
  secondary: "ui-secondary",
  ghost: "ui-ghost",
  danger: "ui-danger",
};
const base = "ui-control inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 no-underline";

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

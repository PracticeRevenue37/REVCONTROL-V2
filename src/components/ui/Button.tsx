import { Children, useContext, useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link } from "@/lib/router-compat";
import { Loader2 } from "lucide-react";

import { flashMissingField } from "./disabled-hint";
import { DashboardFlowContext, FlowContent, IconFlowButton, isFlowIcon } from "./flow-button";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const styles: Record<Variant, string> = {
  primary: "ui-primary",
  secondary: "ui-secondary",
  ghost: "ui-ghost",
  danger: "ui-danger",
};
const base =
  "ui-control inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-55 no-underline";

/** `hint` explains why the button is switched off; shown beside it, as tooltip, and clicking points at the missing field (`hintFor` = field id). */
export function Button({
  hint,
  hintFor,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
  hint?: string;
  hintFor?: string;
  noArrow?: boolean;
}) {
  const id = useId();
  if (!hint || !props.disabled || props.loading) return <BaseButton {...props} />;
  return (
    <span
      className="disabled-hint-wrap"
      title={hint}
      onClick={(e) => flashMissingField(e.currentTarget, hintFor)}
    >
      <BaseButton {...props} title={hint} aria-describedby={id} />
      <span id={id} className="disabled-hint">
        {hint}
      </span>
    </span>
  );
}

function BaseButton({
  variant = "primary",
  loading,
  noArrow,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
  noArrow?: boolean;
}) {
  const dashboard = useContext(DashboardFlowContext);
  const parts = Children.toArray(children);
  const iconOnly = parts.length === 1 && isFlowIcon(parts[0]) && Boolean(rest["aria-label"]);
  const excluded =
    rest.role === "tab" ||
    rest.role === "switch" ||
    rest.role === "menuitem" ||
    Boolean(rest["aria-current"]) ||
    (rest["aria-pressed"] !== undefined && !iconOnly);
  if (dashboard && iconOnly && !excluded)
    return (
      <IconFlowButton
        {...rest}
        label={String(rest["aria-label"])}
        active={rest["aria-pressed"] === true}
        className={`${base} ${styles[variant]} ${className}`}
        disabled={loading || rest.disabled}
        aria-busy={loading || undefined}
      >
        {children}
      </IconFlowButton>
    );
  const flow = dashboard && variant !== "ghost" && !excluded;
  return (
    <button
      {...rest}
      className={`${base} ${styles[variant]} ${flow ? `flow-button flow-${variant === "secondary" ? "secondary" : "primary"}${noArrow ? " flow-no-icon" : ""}` : ""} ${className}`}
      disabled={loading || rest.disabled}
      aria-busy={loading || undefined}
    >
      {flow ? (
        <FlowContent loading={loading} noArrow={noArrow}>
          {children}
        </FlowContent>
      ) : (
        <>
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {children}
        </>
      )}
    </button>
  );
}

export function LinkButton({
  to,
  variant = "primary",
  children,
  className = "",
}: {
  to: string;
  variant?: Variant;
  children: ReactNode;
  className?: string;
}) {
  const flow = useContext(DashboardFlowContext) && variant !== "ghost";
  return (
    <Link
      to={to}
      className={`${base} ${styles[variant]} ${flow ? `flow-button flow-${variant === "secondary" ? "secondary" : "primary"}` : ""} ${className}`}
    >
      {flow ? <FlowContent>{children}</FlowContent> : children}
    </Link>
  );
}

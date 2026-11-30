import * as React from "react";
import { ArrowRight, Loader2, type LucideIcon } from "lucide-react";

export const DashboardFlowContext = React.createContext(false);
type Variant = "primary" | "secondary" | "accent";
type Size = "sm" | "md" | "lg";

export function isFlowIcon(child: React.ReactNode): child is React.ReactElement {
  if (!React.isValidElement(child)) return false;
  const type = child.type as { displayName?: string };
  return (
    Boolean(type?.displayName) &&
    /(?:Icon|Upload|Download|Filter|Plus|Trash|Arrow|Search|More|Loader|Rotate|Chevron|Help|Menu|LogOut|Sun|Moon|Monitor|X)/.test(
      type.displayName ?? "",
    )
  );
}

/** Decorative layers are shared by buttons and links; no nested interactive elements. */
export function FlowContent({
  children,
  icon: Icon,
  loading,
  noArrow,
}: {
  children?: React.ReactNode;
  icon?: LucideIcon;
  loading?: boolean;
  noArrow?: boolean;
}) {
  const parts = React.Children.toArray(children);
  const existingIcon = parts.find(isFlowIcon);
  const label = existingIcon ? parts.filter((part) => part !== existingIcon) : children;
  const symbol = Icon ? <Icon size={16} /> : (existingIcon ?? <ArrowRight size={16} />);
  return (
    <>
      <span className="flow-fill" aria-hidden="true" />
      {!noArrow && (
        <span className="flow-icon flow-icon-left" aria-hidden="true">
          {symbol}
        </span>
      )}
      <span className="flow-label">
        {loading ? (
          <>
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            <span className="sr-only">{label}</span>
          </>
        ) : (
          label
        )}
      </span>
      {!noArrow && (
        <span className="flow-icon flow-icon-right" aria-hidden="true">
          {symbol}
        </span>
      )}
    </>
  );
}

export const FlowButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    text?: string;
    variant?: Variant;
    size?: Size;
    icon?: LucideIcon;
    fullWidth?: boolean;
    loading?: boolean;
  }
>(
  (
    {
      text,
      children,
      variant = "secondary",
      size = "md",
      icon,
      fullWidth,
      className = "",
      loading,
      disabled,
      ...props
    },
    ref,
  ) => (
    <button
      {...props}
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`flow-button flow-${variant} flow-size-${size} ${fullWidth ? "w-full" : ""} ${className}`}
    >
      <FlowContent icon={icon} loading={loading}>
        {children ?? text}
      </FlowContent>
    </button>
  ),
);
FlowButton.displayName = "FlowButton";

export const IconFlowButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    icon?: LucideIcon;
    active?: boolean;
    label: string;
  }
>(({ icon: Icon, active, label, children, className = "", ...props }, ref) => (
  <button
    {...props}
    ref={ref}
    aria-label={label}
    title={props.title ?? label}
    className={`flow-icon-button ${active ? "flow-active" : ""} ${className}`}
  >
    <span className="flow-fill" aria-hidden="true" />
    <span className="flow-icon-symbol">{Icon ? <Icon size={18} /> : children}</span>
  </button>
));
IconFlowButton.displayName = "IconFlowButton";

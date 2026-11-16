import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";

export function Segmented<K extends string>({
  tabs,
  active,
  onChange,
  label,
  role = "group",
  className = "",
}: {
  tabs: [K, ReactNode][];
  active: K;
  onChange: (k: K) => void;
  label?: string;
  role?: "tablist" | "group";
  className?: string;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  return (
    <div className={`ui-segmented ${className}`} role={role} aria-label={label}>
      {tabs.map(([k, l]) => {
        const on = active === k;
        return (
          <button
            type="button"
            key={k}
            {...(role === "tablist"
              ? { role: "tab", "aria-selected": on }
              : { "aria-pressed": on })}
            data-active={on || undefined}
            tabIndex={on ? 0 : -1}
            onKeyDown={(event) => {
              const index = tabs.findIndex(([key]) => key === k);
              const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
                : event.key === "ArrowRight" ? (index + 1) % tabs.length
                : event.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length : null;
              if (next === null) return;
              event.preventDefault();
              const target = tabs[next];
              if (!target) return;
              onChange(target[0]);
              event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
            }}
            onClick={() => onChange(k)}
            className="ui-segment"
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                className="ui-segment-pill"
                transition={{ duration: reduce ? 0 : 0.3, ease: "easeInOut" }}
              />
            )}
            <span className="ui-segment-label">{l}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Tabs<K extends string>({
  tabs,
  active,
  onChange,
  wrap = false,
}: {
  tabs: [K, ReactNode][];
  active: K;
  onChange: (k: K) => void;
  wrap?: boolean;
}) {
  return (
    <div
      data-tour="tabs"
      className={`no-print relative z-10 mb-6 max-w-full ${wrap ? "" : "ui-tabs-scroll scroll-fade overflow-x-auto overflow-y-hidden"}`}
    >
      <Segmented
        tabs={tabs}
        active={active}
        onChange={onChange}
        label="Sections"
        role="group"
        className={wrap ? "flex-wrap" : "ui-segmented-nowrap"}
      />
    </div>
  );
}

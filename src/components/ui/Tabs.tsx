import type { ReactNode } from "react";

export function Tabs<K extends string>({ tabs, active, onChange, wrap = false }: { tabs: [K, ReactNode][]; active: K; onChange: (k: K) => void; wrap?: boolean }) {
  return (
    <div data-tour="tabs" className="no-print relative mb-6 border-b border-slate-200">
      <div className={wrap ? "flex flex-wrap gap-x-1 gap-y-1" : "scroll-fade -mb-px flex gap-1 overflow-x-auto pr-8 md:[mask-image:none]"} role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={active === k} onClick={() => onChange(k)}
            className={`ui-control whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${active === k ? "border-brand-700 text-brand-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

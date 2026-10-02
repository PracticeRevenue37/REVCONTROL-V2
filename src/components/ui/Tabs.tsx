import type { ReactNode } from "react";

export function Tabs<K extends string>({ tabs, active, onChange }: { tabs: [K, ReactNode][]; active: K; onChange: (k: K) => void }) {
  return (
    <div className="no-print mb-6 flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist">
      {tabs.map(([k, label]) => (
        <button key={k} role="tab" aria-selected={active === k} onClick={() => onChange(k)}
          className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${active === k ? "border-brand-700 text-brand-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

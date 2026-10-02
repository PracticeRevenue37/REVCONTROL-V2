import type { ReactNode } from "react";

export type Column<T> = { key: string; header: ReactNode; render?: (row: T) => ReactNode; className?: string };

export function Table<T>({ columns, rows, empty = "Nothing here yet.", rowKey, onRowClick }:
  { columns: Column<T>[]; rows: T[]; empty?: ReactNode; rowKey?: (r: T, i: number) => string; onRowClick?: (r: T) => void }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50">
          <tr>{columns.map((c) => <th key={c.key} className={`th ${c.className ?? ""}`}>{c.header}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => (
            <tr key={rowKey ? rowKey(r, i) : i} className={onRowClick ? "cursor-pointer hover:bg-slate-50 focus:bg-slate-50 focus:outline-none" : ""}
              onClick={() => onRowClick?.(r)} tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={onRowClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onRowClick(r); } } : undefined}>
              {columns.map((c) => (
                <td key={c.key} className={`td ${c.className ?? ""}`}>
                  {c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

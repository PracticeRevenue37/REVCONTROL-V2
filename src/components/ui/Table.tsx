import type { ReactNode } from "react";

export type Column<T> = {
  key: string;
  header: ReactNode;
  render?: (row: T) => ReactNode;
  className?: string;
};

export function Table<T>({
  columns,
  rows,
  empty = "Nothing here yet.",
  rowKey,
  onRowClick,
}: {
  columns: Column<T>[];
  rows: T[];
  empty?: ReactNode;
  rowKey?: (r: T, i: number) => string;
  onRowClick?: (r: T) => void;
}) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <div className="ui-table-scroll overflow-x-auto" tabIndex={0} role="region" aria-label="Data table">
      <table className="ui-table min-w-full">
        <thead className="bg-slate-50">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`th ${c.key === "cpt" || c.key === "status" ? "whitespace-nowrap" : ""} ${c.className ?? ""}`}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => (
            <tr
              key={rowKey ? rowKey(r, i) : i}
              className={onRowClick ? "ui-clickable-row cursor-pointer" : ""}
              onClick={() => onRowClick?.(r)}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onRowClick(r);
                      }
                    }
                  : undefined
              }
            >
              {columns.map((c) => {
                const content = c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? "");
                const scalar = typeof content === "string" || typeof content === "number";
                return (
                  <td key={c.key} className={`td ${scalar ? "ui-table-value" : ""} ${c.key === "cpt" || c.key === "status" ? "whitespace-nowrap" : ""} ${c.className ?? ""}`}>
                    {content}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

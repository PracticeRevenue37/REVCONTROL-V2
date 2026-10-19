import { useContext, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Inbox, Search, SlidersHorizontal, X } from 'lucide-react';
import { AdminPresentationContext } from './admin-presentation';
import { Button } from './Button';

export type Column<T> = { key: string; header: ReactNode; render?: (row: T) => ReactNode; className?: string };

export function Table<T>({ columns, rows, empty = "Nothing here yet.", rowKey, onRowClick }:
  { columns: Column<T>[]; rows: T[]; empty?: ReactNode; rowKey?: (r: T, i: number) => string; onRowClick?: (r: T) => void }) {
  const admin = useContext(AdminPresentationContext);
  if (admin) return <AdminTable columns={columns} rows={rows} empty={empty} rowKey={rowKey} onRowClick={onRowClick} />;
  if (!rows.length) return <p className="py-6 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <div className="ui-table-scroll overflow-x-auto">
      <table className="ui-table min-w-full">
        <thead className="bg-slate-50">
          <tr>{columns.map((c) => <th key={c.key} className={`th ${c.className ?? ""}`}>{c.header}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => (
            <tr key={rowKey ? rowKey(r, i) : i} className={onRowClick ? "ui-clickable-row cursor-pointer" : ""}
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

function AdminTable<T>({ columns, rows, empty, rowKey, onRowClick }: { columns: Column<T>[]; rows: T[]; empty: ReactNode; rowKey?: (r: T, i: number) => string; onRowClick?: (r: T) => void }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ key: string; descending: boolean } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [status, setStatus] = useState('');
  const statusKey = ['status', 'lead_status', 'role'].find(key => rows.some(row => typeof (row as Record<string, unknown>)[key] === 'string'));
  const statuses = statusKey ? [...new Set(rows.map(row => String((row as Record<string, unknown>)[statusKey] ?? '')).filter(Boolean))] : [];
  const indexed = useMemo(() => rows.map((row, index) => ({ row, key: rowKey?.(row, index) ?? String(index) })), [rows, rowKey]);
  const matching = indexed.filter(({ row }) => {
    const record = row as Record<string, unknown>;
    const text = Object.values(record).filter(value => typeof value === 'string' || typeof value === 'number').join(' ').toLowerCase();
    return text.includes(search.toLowerCase()) && (!status || (statusKey && String(record[statusKey]) === status));
  });
  if (sort) matching.sort((a, b) => {
    const first = (a.row as Record<string, unknown>)[sort.key], second = (b.row as Record<string, unknown>)[sort.key];
    const comparison = typeof first === 'number' && typeof second === 'number' ? first - second : String(first ?? '').localeCompare(String(second ?? ''), undefined, { numeric: true });
    return sort.descending ? -comparison : comparison;
  });
  const currentPage = Math.min(page, Math.max(0, Math.ceil(matching.length / 10) - 1));
  const shown = matching.slice(currentPage * 10, currentPage * 10 + 10);
  const selectedKeys = selected.filter(key => indexed.some(item => item.key === key));
  const allShown = shown.length > 0 && shown.every(item => selectedKeys.includes(item.key));
  const changeSearch = (value: string) => { setSearch(value); setPage(0); };
  return <div className="admin-data-table">
    <div className="admin-table-toolbar"><label className="admin-table-search"><Search size={17} /><input aria-label="Search table" placeholder="Search records…" value={search} onChange={event => changeSearch(event.target.value)} /></label>{statuses.length > 0 && <Button variant="secondary" aria-expanded={filterOpen} onClick={() => setFilterOpen(value => !value)}><SlidersHorizontal size={16} />Filter{status && ' · 1'}</Button>}<span className="admin-table-total">{rows.length} records</span></div>
    {filterOpen && <div className="admin-table-filters"><label>Filter by {statusKey?.replaceAll('_', ' ')}<select aria-label="Table status filter" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}><option value="">All</option>{statuses.map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></label>{status && <Button variant="ghost" onClick={() => setStatus('')}>Clear filter</Button>}</div>}
    {rows.length ? <div className="ui-table-scroll"><table className="ui-table admin-table"><thead><tr><th className="admin-select-cell"><input type="checkbox" aria-label="Select visible rows" checked={allShown} onChange={() => setSelected(current => allShown ? current.filter(key => !shown.some(item => item.key === key)) : [...new Set([...current, ...shown.map(item => item.key)])])} /></th>{columns.map(column => {
      const sortable = rows.some(row => ['string', 'number'].includes(typeof (row as Record<string, unknown>)[column.key]));
      return <th key={column.key} className={column.className} aria-sort={sort?.key === column.key ? sort.descending ? 'descending' : 'ascending' : undefined}>{sortable ? <Button variant="ghost" className="admin-sort" aria-label={`Sort by ${typeof column.header === 'string' ? column.header : column.key}`} onClick={() => { setSort(current => ({ key: column.key, descending: current?.key === column.key ? !current.descending : false })); setPage(0); }}>{column.header}{sort?.key === column.key && sort.descending ? <ArrowDown size={13} /> : <ArrowUp size={13} />}</Button> : column.header}</th>;
    })}</tr></thead><tbody>{shown.map(({ row, key }) => <tr key={key} data-selected={selectedKeys.includes(key)} tabIndex={onRowClick ? 0 : undefined} className={onRowClick ? 'ui-clickable-row' : ''} onClick={event => { if (!(event.target instanceof Element) || !event.target.closest('button,a,input,select,textarea')) onRowClick?.(row); }} onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onRowClick?.(row); } }}><td className="admin-select-cell"><input type="checkbox" aria-label={`Select row ${key}`} checked={selectedKeys.includes(key)} onChange={() => setSelected(current => current.includes(key) ? current.filter(value => value !== key) : [...current, key])} /></td>{columns.map(column => <td key={column.key} className={column.className}>{column.render ? column.render(row) : String((row as Record<string, unknown>)[column.key] ?? '')}</td>)}</tr>)}</tbody></table>{!shown.length && <div className="admin-table-empty"><Search size={24} /><p>No matching records</p><Button variant="secondary" onClick={() => { changeSearch(''); setStatus(''); }}>Clear filters</Button></div>}</div> : <div className="admin-table-empty"><span><Inbox size={26} /></span><p>{empty}</p></div>}
    {matching.length > 0 && <div className="admin-pagination"><span>Showing {currentPage * 10 + 1}–{Math.min((currentPage + 1) * 10, matching.length)} of {matching.length}</span><div><Button variant="ghost" aria-label="Previous page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17} /></Button><span>{currentPage + 1} / {Math.ceil(matching.length / 10)}</span><Button variant="ghost" aria-label="Next page" disabled={(currentPage + 1) * 10 >= matching.length} onClick={() => setPage(currentPage + 1)}><ChevronRight size={17} /></Button></div></div>}
    {selectedKeys.length > 0 && <div className="admin-bulk-bar" role="status"><strong>{selectedKeys.length} selected</strong><Button variant="secondary" aria-label="Clear selection" onClick={() => setSelected([])}><X size={16} />Clear selection</Button></div>}
  </div>;
}

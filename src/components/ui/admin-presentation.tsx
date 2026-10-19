import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type AdminSearchEntry = { id: string; label: string; detail: string; open: () => void };
type AdminPresentation = { entries: AdminSearchEntry[]; register: (id: string, entries: AdminSearchEntry[]) => void };
export const AdminPresentationContext = createContext<AdminPresentation | null>(null);
export function AdminPresentationProvider({ children }: { children: ReactNode }) {
  const [sources, setSources] = useState<Record<string, AdminSearchEntry[]>>({});
  const [register] = useState(() => (id: string, entries: AdminSearchEntry[]) => setSources(current => ({ ...current, [id]: entries })));
  return <AdminPresentationContext.Provider value={{ entries: Object.values(sources).flat(), register }}>{children}</AdminPresentationContext.Provider>;
}
export function useAdminSearchEntries(id: string, entries: AdminSearchEntry[]) {
  const context = useContext(AdminPresentationContext);
  const register = context?.register;
  useEffect(() => {
    register?.(id, entries);
    return () => register?.(id, []);
  }, [id, entries, register]);
}
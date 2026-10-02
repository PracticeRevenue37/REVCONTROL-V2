import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react";

type Kind = "info" | "success" | "warning" | "error";
const kinds: Record<Kind, [string, typeof Info]> = {
  info: ["border-sky-200 bg-sky-50 text-sky-900", Info], success: ["border-emerald-200 bg-emerald-50 text-emerald-900", CheckCircle2],
  warning: ["border-amber-200 bg-amber-50 text-amber-900", AlertTriangle], error: ["border-red-200 bg-red-50 text-red-900", XCircle],
};
export function Alert({ kind = "info", title, children }: { kind?: Kind; title?: ReactNode; children?: ReactNode }) {
  const [cls, Icon] = kinds[kind];
  return (
    <div className={`flex gap-3 rounded-md border px-4 py-3 text-sm ${cls}`} role={kind === "error" ? "alert" : "status"}>
      <Icon className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
      <div>{title && <div className="font-medium">{title}</div>}{children}</div>
    </div>
  );
}
export function Spinner({ label = "Loading..." }: { label?: string }) {
  return <div className="flex items-center gap-2 py-8 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />{label}</div>;
}
export function Empty({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 px-6 py-10 text-center">
      <div className="font-medium text-slate-700">{title}</div>
      {children && <div className="mt-1 text-sm text-slate-500">{children}</div>}
    </div>
  );
}
export function Loadable<T>({ state, children }: { state: { loading: boolean; error: string | null; data: T | undefined }; children: (d: T) => ReactNode }) {
  if (state.error) return <Alert kind="error">{state.error}</Alert>;
  if (state.loading || state.data === undefined) return <Spinner />;
  return <>{children(state.data)}</>;
}

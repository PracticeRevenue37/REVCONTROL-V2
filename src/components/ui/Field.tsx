import type React from "react";
import { Select as RSelect, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export function Field({ label, hint, error, children, required }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; required?: boolean }) {
  return (
    <label className="block">
      <span className="label">{label}{required && <span className="text-foreground"> *</span>}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-sm text-muted-foreground">{hint}</span>}
      {error && <span className="ui-error mt-1 block text-sm" role="alert">{error}</span>}
    </label>
  );
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`input ${p.className ?? ""}`} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={`input ${p.className ?? ""}`} />;
const ALL = "__all__";
export function Select({ options, placeholder, value, defaultValue, onChange, className = "", disabled, id, name, required, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { options: (string | [string, string])[]; placeholder?: string }) {
  const toKey = (v: unknown) => (v === "" || v == null ? ALL : String(v));
  const items = options.map((o) => (Array.isArray(o) ? o : [o, o]) as [string, string]);
  const emit = (k: string) => {
    const v = k === ALL ? "" : k;
    onChange?.({ target: { value: v, name }, currentTarget: { value: v, name } } as unknown as React.ChangeEvent<HTMLSelectElement>);
  };
  return (
    <RSelect value={value !== undefined ? toKey(value) : undefined} defaultValue={defaultValue !== undefined ? toKey(defaultValue) : undefined} onValueChange={emit} disabled={disabled} name={name} required={required}>
      <SelectTrigger id={id} aria-label={p["aria-label"]} className={`ui-select-trigger ${className}`}><SelectValue placeholder={placeholder ?? "Select…"} /></SelectTrigger>
      <SelectContent className="ui-select-content">
        {placeholder !== undefined && <SelectItem value={ALL}>{placeholder}</SelectItem>}
        {items.filter(([v]) => v !== "").map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
      </SelectContent>
    </RSelect>
  );
}
export function Checkbox({ label, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-foreground">
      <input type="checkbox" {...p} className="h-[18px] w-[18px] shrink-0 cursor-pointer rounded-md accent-[var(--ctl-accent)]" />
      <span>{label}</span>
    </label>
  );
}

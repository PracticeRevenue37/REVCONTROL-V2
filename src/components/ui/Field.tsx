import * as React from "react";
import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Select as RSelect, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

export function Field({
  label,
  hint,
  error,
  children,
  required,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  required?: boolean;
}) {
  const labelId = useId();
  return (
    <label className="block">
      <span className="label" id={labelId}>
        {label}
        {required && <span className="text-foreground"> *</span>}
      </span>
      {React.Children.map(children, (child) => {
        if (!React.isValidElement<Record<string, unknown>>(child)) return child;
        if (![Select, Input, Textarea, PasswordInput].includes(child.type as typeof Select)) return child;
        return React.cloneElement(child, {
          ...(child.type === Select ? { "aria-labelledby": labelId } : {}),
          "aria-invalid": error ? true : child.props["aria-invalid"],
          "aria-describedby": [child.props["aria-describedby"], error || hint ? `${labelId}-detail` : null].filter(Boolean).join(" ") || undefined,
        });
      })}
      {hint && !error && <span id={`${labelId}-detail`} className="mt-1 block text-sm text-muted-foreground">{hint}</span>}
      {error && (
        <span id={`${labelId}-detail`} className="ui-error mt-1 block text-sm" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => (
  <input {...p} className={`input ${p.className ?? ""}`} />
);

/** Password field with a show/hide eye button inside the field's right edge. */
export function PasswordInput({ className = "", ...p }: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  return (
    <span className="ui-password">
      <Input
        {...p}
        type={shown ? "text" : "password"}
        className={`ui-password-input ${className}`}
      />
      <button
        type="button"
        className="ui-password-toggle"
        aria-label={shown ? "Hide password" : "Show password"}
        title={shown ? "Hide password" : "Show password"}
        disabled={p.disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault();
          setShown((s) => !s);
        }}
      >
        {shown ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </span>
  );
}
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea {...p} className={`input ${p.className ?? ""}`} />
);
const ALL = "__all__";
export function Select({
  options,
  placeholder,
  value,
  defaultValue,
  onChange,
  onOpenChange,
  className = "",
  disabled,
  id,
  name,
  required,
  ...p
}: SelectHTMLAttributes<HTMLSelectElement> & {
  options: (string | [string, string])[];
  placeholder?: string;
  onOpenChange?: (open: boolean) => void;
}) {
  const toKey = (v: unknown) => (v === "" || v == null ? ALL : String(v));
  const items = options.map((o) => (Array.isArray(o) ? o : [o, o]) as [string, string]);
  const emptyLabel = placeholder ?? items.find(([v]) => v === "")?.[1];
  const emit = (k: string) => {
    const v = k === ALL ? "" : k;
    onChange?.({
      target: { value: v, name },
      currentTarget: { value: v, name },
    } as unknown as React.ChangeEvent<HTMLSelectElement>);
  };
  return (
    <RSelect
      value={value !== undefined ? toKey(value) : undefined}
      defaultValue={defaultValue !== undefined ? toKey(defaultValue) : undefined}
      onValueChange={emit}
      onOpenChange={onOpenChange}
      disabled={disabled}
      name={name}
      required={required}
    >
      <SelectTrigger
        id={id}
        aria-label={p["aria-label"]}
        aria-labelledby={p["aria-labelledby"]}
        aria-describedby={p["aria-describedby"]}
        aria-invalid={p["aria-invalid"]}
        className={`ui-select-trigger ${className}`}
      >
        <SelectValue placeholder={emptyLabel ?? "Select…"} />
      </SelectTrigger>
      <SelectContent className="ui-select-content">
        {emptyLabel !== undefined && <SelectItem value={ALL}>{emptyLabel}</SelectItem>}
        {items
          .filter(([v]) => v !== "")
          .map(([v, l]) => (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          ))}
      </SelectContent>
    </RSelect>
  );
}
export function Checkbox({
  label,
  ...p
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-foreground">
      <input
        type="checkbox"
        {...p}
        className="h-[18px] w-[18px] shrink-0 cursor-pointer rounded-md accent-[var(--ctl-accent)]"
      />
      <span>{label}</span>
    </label>
  );
}

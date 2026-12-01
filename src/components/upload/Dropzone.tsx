import { useRef, useState } from "react";
import { UploadCloud } from "lucide-react";

/** Drag-and-drop zone with browser-side type and size checks (PRD 4 step 7). */
export function Dropzone({
  onFiles,
  accept,
  maxBytes,
  disabled,
  label,
}: {
  onFiles: (files: File[], rejected: string[]) => void;
  accept: RegExp;
  maxBytes: number;
  disabled?: boolean;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = (list: FileList | null) => {
    if (disabled || !list) return;
    const ok: File[] = [],
      bad: string[] = [];
    for (const f of Array.from(list)) {
      if (/\.pdf$/i.test(f.name) && !accept.test(f.name))
        bad.push(
          `${f.name}: this looks like a PDF of the report. Please export it as Excel or CSV.`,
        );
      else if (/\.xml$/i.test(f.name) && !accept.test(f.name))
        bad.push(
          `${f.name}: this looks like an XML file. Please export it as Excel, CSV, or X12 (835/837P).`,
        );
      else if (!accept.test(f.name)) bad.push(`${f.name}: file type not supported`);
      else if (f.size > maxBytes)
        bad.push(`${f.name}: larger than ${Math.round(maxBytes / 1024 / 1024)} MB`);
      else ok.push(f);
    }
    onFiles(ok, bad);
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) take(e.dataTransfer.files);
      }}
      onClick={() => !disabled && input.current?.click()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          input.current?.click();
        }
      }}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      className={`ui-dropzone flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition
        ${disabled ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60" : over ? "border-brand-600 bg-brand-50" : "border-slate-300 hover:border-brand-500"}`}
    >
      <UploadCloud className="h-8 w-8 text-brand-700" />
      <div className="mt-2 font-medium">{label ?? "Drop files here or click to choose"}</div>
      <div className="text-xs text-slate-500">
        CSV, Excel, 835 / 837P (X12) or a ZIP of these · up to {Math.round(maxBytes / 1024 / 1024)}{" "}
        MB each
      </div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        disabled={disabled}
        accept=".csv,.xlsx,.xls,.txt,.tsv,.dat,.edi,.835,.837,.x12,.zip"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

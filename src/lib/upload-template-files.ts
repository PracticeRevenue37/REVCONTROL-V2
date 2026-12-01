import * as XLSX from "xlsx";
import { zipSync, strToU8 } from "fflate";
import { UPLOAD_TEMPLATES, instructionRows, templateRows, type UploadTemplate } from "./upload-templates";
import { isSupplementalUpload } from "./supplemental-audit";

const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const templateCsv = (t: UploadTemplate) =>
  templateRows(t).map((r) => r.map(esc).join(",")).join("\n") + "\n";

export function templateXlsx(t: UploadTemplate): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(templateRows(t)), "Template");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(instructionRows(t)), "Instructions");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

export function allTemplatesZip(supplementalEnabled = false): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  for (const t of UPLOAD_TEMPLATES) {
    if (!supplementalEnabled && isSupplementalUpload(t.type)) continue;
    files[`${t.filename}.csv`] = strToU8(templateCsv(t));
    files[`${t.filename}.xlsx`] = new Uint8Array(templateXlsx(t));
  }
  return zipSync(files);
}

export function saveFile(data: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

import type { RefObject } from "react";
import { ChevronDown, Download } from "lucide-react";
import { Button } from "@/components/ui";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UPLOAD_TEMPLATES } from "@/lib/upload-templates";
import { allTemplatesZip, saveFile, templateCsv, templateXlsx } from "@/lib/upload-template-files";
import { isSupplementalUpload } from "@/lib/supplemental-audit";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function TemplatesDropdown({
  open,
  onOpenChange,
  triggerRef,
  supplementalEnabled = false,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerRef?: RefObject<HTMLDivElement | null>;
  supplementalEnabled?: boolean;
}) {
  const close = () => onOpenChange?.(false);
  return (
    <div ref={triggerRef} className="inline-flex">
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" type="button" noArrow>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download templates
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-2">
        <div className="px-2 pb-1.5 text-xs font-medium text-muted-foreground">
          Spreadsheet templates (remove example rows before uploading)
        </div>
        <ul className="space-y-1">
          {UPLOAD_TEMPLATES.filter(t => supplementalEnabled || !isSupplementalUpload(t.type)).map((t) => (
            <li
              key={t.key}
              className="flex items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-muted/50"
            >
              <span className="truncate font-medium text-foreground">{t.label}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-label={`Download ${t.label} template as CSV`}
                  className="rounded border border-border px-2 py-0.5 text-xs font-medium text-foreground hover:bg-muted"
                  onClick={() => {
                    saveFile(templateCsv(t), `${t.filename}.csv`, "text/csv;charset=utf-8");
                    close();
                  }}
                >
                  CSV
                </button>
                <button
                  type="button"
                  aria-label={`Download ${t.label} template as Excel`}
                  className="rounded border border-border px-2 py-0.5 text-xs font-medium text-foreground hover:bg-muted"
                  onClick={() => {
                    saveFile(templateXlsx(t), `${t.filename}.xlsx`, XLSX_MIME);
                    close();
                  }}
                >
                  Excel
                </button>
              </span>
            </li>
          ))}
        </ul>
        <DropdownMenuSeparator className="my-2" />
        <button
          type="button"
          className="flex w-full items-center justify-center gap-2 rounded-sm px-2 py-1.5 text-sm font-medium text-foreground hover:bg-muted"
          onClick={() => {
            saveFile(
              allTemplatesZip(supplementalEnabled) as BlobPart,
              "revcontrol-upload-templates.zip",
              "application/zip",
            );
            close();
          }}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          All templates (ZIP)
        </button>
      </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
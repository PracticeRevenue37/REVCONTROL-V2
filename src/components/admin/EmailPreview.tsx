import { useMemo, useState } from "react";
import { EMAIL_TEMPLATES, SAMPLE_DATA, renderEmail } from "@/lib/email-templates";
import { Card, Field, Select } from "@/components/ui";

const requested = [
  ["welcome", "Welcome"],
  ["baa_signed", "Signed BAA copy"],
  ["upload_problem", "Upload problem"],
  ["report_ready", "Report ready"],
  ["sample_ready", "Tier 2 chart note list"],
  ["reminder_2", "Upload reminder — 2 days"],
  ["reminder_5", "Upload reminder — 5 days"],
] as [string, string][];

/** Renders every app email with sample (fictional) data — the same HTML the server sends. */
export function EmailPreview() {
  const [t, setT] = useState<string>(EMAIL_TEMPLATES[0]);
  const [mode, setMode] = useState<"html" | "text">("html");
  const mail = useMemo(
    () =>
      renderEmail(
        t.startsWith("reminder_") ? "reminder_upload" : t,
        t === "call_request_team"
          ? {
              name: "Synthetic Caller",
              practice: "Synthetic Practice",
              email: "caller@example.test",
              phone: "+1 202 555 0123",
              day: "2026-12-01",
              start: "09:00",
              end: "10:00",
              timezone: "America/New_York",
              topic: "pricing",
            }
          : SAMPLE_DATA,
        "https://example.test",
      ),
    [t],
  );
  return (
    <Card title="Email preview">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Template">
          <Select
            value={t}
            onChange={(e) => setT(e.target.value)}
            options={[
              ...requested,
              ...EMAIL_TEMPLATES.filter(
                (k) => !requested.some(([id]) => id === k) && k !== "reminder_upload",
              ).map((k) => [k, k.replace(/_/g, " ")] as [string, string]),
            ]}
          />
        </Field>
        <Field label="Version">
          <Select
            value={mode}
            onChange={(e) => setMode(e.target.value as "html" | "text")}
            options={[
              ["html", "HTML"],
              ["text", "Plain text"],
            ]}
          />
        </Field>
      </div>
      <p className="mt-4 text-sm">
        <strong>Subject:</strong> {mail.subject}
      </p>
      {mode === "html" ? (
        <iframe
          title="Email preview"
          srcDoc={mail.html}
          sandbox=""
          className="mt-3 h-[640px] w-full rounded-lg border"
        />
      ) : (
        <pre className="mt-3 whitespace-pre-wrap break-words rounded-lg border p-4 text-sm">
          {mail.text}
        </pre>
      )}
      <p className="mt-3 text-sm">
        Fictional example · No email sent{t === "baa_signed" ? " · Signed PDF not loaded" : ""}
        {t === "reminder_2" || t === "reminder_5" ? " · Both reminders use the same email" : ""}
      </p>
    </Card>
  );
}

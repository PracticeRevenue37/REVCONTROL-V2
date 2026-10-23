import { useMemo, useState } from "react";
import { EMAIL_TEMPLATES, SAMPLE_DATA, renderEmail } from "@/lib/email-templates";
import { Card, Field, Select } from "@/components/ui";

/** Renders every app email with sample (fictional) data — the same HTML the server sends. */
export function EmailPreview() {
  const [t, setT] = useState<string>(EMAIL_TEMPLATES[0]);
  const [mode, setMode] = useState<"html" | "text">("html");
  const mail = useMemo(() => renderEmail(t, SAMPLE_DATA, typeof window === "undefined" ? "" : window.location.origin), [t]);
  return (
    <Card title="Email preview">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Template"><Select value={t} onChange={(e) => setT(e.target.value)}>
          {EMAIL_TEMPLATES.map((k) => <option key={k} value={k}>{k.replace(/_/g, " ")}</option>)}</Select></Field>
        <Field label="Version"><Select value={mode} onChange={(e) => setMode(e.target.value as "html" | "text")}>
          <option value="html">HTML</option><option value="text">Plain text</option></Select></Field>
      </div>
      <p className="mt-4 text-sm"><strong>Subject:</strong> {mail.subject}</p>
      {mode === "html"
        ? <iframe title="Email preview" srcDoc={mail.html} sandbox="" className="mt-3 h-[640px] w-full rounded-xl border" />
        : <pre className="mt-3 whitespace-pre-wrap rounded-xl border p-4 text-sm">{mail.text}</pre>}
      <p className="settings-unavailable mt-3">Sample data is fictional. "Send test email to me" is not connected yet — it needs the email domain verified first.</p>
    </Card>
  );
}

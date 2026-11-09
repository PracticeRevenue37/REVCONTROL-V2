import { useMemo, useState } from "react";
import { EMAIL_TEMPLATES, SAMPLE_DATA, renderEmail } from "@/lib/email-templates";
import { Alert, Button, Card, Field, Select } from "@/components/ui";
import { invoke } from "@/lib/api";

/** Renders every app email with sample (fictional) data — the same HTML the server sends. */
export function EmailPreview() {
  const [t, setT] = useState<string>(EMAIL_TEMPLATES[0]);
  const [mode, setMode] = useState<"html" | "text">("html");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(
    null,
  );
  const sendTest = async () => {
    setSending(true);
    setNotice(null);
    try {
      const r = await invoke<{ to: string }>("email-test", { template: t });
      setNotice({ kind: "success", text: `Test email sent to ${r.to}.` });
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      setNotice(
        m === "Sending domain not verified yet"
          ? { kind: "info", text: "Sending domain not verified yet" }
          : { kind: "error", text: m || "The test email could not be sent." },
      );
    } finally {
      setSending(false);
    }
  };
  const mail = useMemo(
    () => renderEmail(t, SAMPLE_DATA, typeof window === "undefined" ? "" : window.location.origin),
    [t],
  );
  return (
    <Card title="Email preview">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Template">
          <Select
            value={t}
            onChange={(e) => setT(e.target.value)}
            options={EMAIL_TEMPLATES.map((k) => [k, k.replace(/_/g, " ")] as [string, string])}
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
          className="mt-3 h-[640px] w-full rounded-xl border"
        />
      ) : (
        <pre className="mt-3 whitespace-pre-wrap rounded-xl border p-4 text-sm">{mail.text}</pre>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant="secondary" loading={sending} onClick={sendTest}>
          Send test email to me
        </Button>
        <span className="text-sm">Sample data is fictional.</span>
      </div>
      {notice && (
        <div className="mt-3">
          <Alert kind={notice.kind}>{notice.text}</Alert>
        </div>
      )}
    </Card>
  );
}

import { useState, type FormEvent } from "react";
import { useAuth } from "@/lib/auth";
import { invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { CALL_CONFIRMATION, CALL_TOPICS, validateCallRequest } from "@/lib/call-requests";
import { Turnstile } from "@/components/Turnstile";
import { Alert, Button, Field, Input, Select } from "@/components/ui";

export function CallRequestForm() {
  const { ctx, session } = useAuth();
  const flag = useAsync(
    () => rpc<boolean>("feature_enabled", { p_flag: "call_requests", p_org: ctx?.org_id ?? null }),
    [ctx?.org_id],
  );
  const [contact, setContact] = useState({
    name: ctx?.full_name ?? "",
    practice: ctx?.org_name ?? "",
    email: session?.user.email ?? "",
    phone: "",
    day: "",
    start: "09:00",
    end: "10:00",
    timezone: "America/New_York",
    topic: "free audit review",
  });
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [reset, setReset] = useState(0);
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const value = validateCallRequest(contact);
      if (!captcha) throw new Error("Please complete the security check.");
      const submissionKey = key ?? crypto.randomUUID();
      setKey(submissionKey);
      setBusy(true);
      const result = await invoke<{ ok: boolean }>("call-requests", {
        contact: value,
        submission_key: submissionKey,
        captcha,
      });
      if (!result.ok) throw new Error("We couldn't save your request. Please try again.");
      setDone(true);
    } catch (e) {
      setError(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Check your business contact details and preferred time.",
      );
    } finally {
      setBusy(false);
      setCaptcha(null);
      setReset((n) => n + 1);
    }
  };
  if (done)
    return (
      <div role="status">
        <Alert kind="success">{CALL_CONFIRMATION}</Alert>
      </div>
    );
  if (flag.data !== true)
    return (
      <Alert kind="info">
        {flag.loading
          ? "Checking call availability…"
          : "Call requests are not open yet. Please contact our team."}
      </Alert>
    );
  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-muted-foreground">Please don't include any patient information.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(
          [
            ["name", "Business contact name"],
            ["practice", "Practice name"],
            ["email", "Work email"],
            ["phone", "Phone"],
            ["day", "Preferred day"],
            ["start", "Window starts"],
            ["end", "Window ends"],
            ["timezone", "Time zone"],
          ] as const
        ).map(([key, label]) => (
          <Field key={key} label={label} required>
            <Input
              required
              type={
                key === "email"
                  ? "email"
                  : key === "day"
                    ? "date"
                    : key === "start" || key === "end"
                      ? "time"
                      : key === "phone"
                        ? "tel"
                        : "text"
              }
              value={contact[key]}
              maxLength={key === "practice" ? 200 : key === "email" ? 254 : 100}
              onChange={(e) => {
                setContact({ ...contact, [key]: e.target.value });
                setKey(null);
              }}
            />
          </Field>
        ))}
      </div>
      <Field label="Topic">
        <Select
          options={[...CALL_TOPICS]}
          value={contact.topic}
          onChange={(e) => {
            setContact({ ...contact, topic: e.target.value });
            setKey(null);
          }}
        />
      </Field>
      <Turnstile onToken={setCaptcha} resetKey={reset} />
      {error && <Alert kind="error">{error}</Alert>}
      <Button
        type="submit"
        disabled={busy || !captcha}
        hint={!captcha ? "Complete the security check" : undefined}
      >
        {busy ? "Sending…" : "Request a call"}
      </Button>
    </form>
  );
}

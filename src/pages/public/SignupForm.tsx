import { useState, type FormEvent } from "react";
import { useNavigate } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { consentGiven, storedUtm } from "@/lib/tracking";
import { CONTACT_CONSENT_TEXT, PM_SYSTEMS, PROVIDER_COUNTS, SPECIALTIES } from "@/lib/constants";
import { Alert, Button, Checkbox, Field, Input, Select } from "@/components/ui";

/** Short lead form (PRD 12.1 /free-audit): creates the account, the practice and the CRM lead. */
export function SignupForm({ compact }: { compact?: boolean }) {
  const nav = useNavigate();
  const [f, setF] = useState({ full_name: "", email: "", phone: "", practice_name: "", specialty: "Dermatology", provider_count: "",
    pm_system: "", password: "", terms: false, consent: false });
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string; checked?: boolean; type?: string } }) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!f.terms) return setErr("Please agree to the terms and privacy policy.");
    if (f.password.length < 10) return setErr("Use a password of at least 10 characters.");
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(), password: f.password,
      options: {
        emailRedirectTo: `${window.location.origin}/app/onboarding`,
        data: { full_name: f.full_name.trim(), phone: f.phone.trim(), practice_name: f.practice_name.trim(), specialty: f.specialty,
          provider_count: parseInt(f.provider_count, 10) || null, pm_system: f.pm_system, utm: { ...storedUtm(), ad_consent: consentGiven() ? "yes" : "no" },
          terms_accepted: f.terms, contact_consent: f.consent, contact_consent_text: f.consent ? CONTACT_CONSENT_TEXT : null },
      },
    });
    setBusy(false);
    if (error) return setErr(errorText(error));
    if (data.session) nav("/app/onboarding");
    else setSent(true);
  };

  if (sent) {
    return <Alert kind="success" title="Check your email">We sent a verification link to {f.email}. Open it to continue setting up your free audit.</Alert>;
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      {err && <Alert kind="error">{err}</Alert>}
      <div className={`grid gap-4 ${compact ? "" : "sm:grid-cols-2"}`}>
        <Field label="Your name" required><Input required value={f.full_name} onChange={set("full_name")} autoComplete="name" /></Field>
        <Field label="Work email" required><Input required type="email" value={f.email} onChange={set("email")} autoComplete="email" /></Field>
        <Field label="Phone" required><Input required type="tel" value={f.phone} onChange={set("phone")} autoComplete="tel" /></Field>
        <Field label="Practice name" required><Input required value={f.practice_name} onChange={set("practice_name")} autoComplete="organization" /></Field>
        <Field label="Specialty" required><Select required value={f.specialty} onChange={set("specialty")} options={SPECIALTIES} /></Field>
        <Field label="Number of providers" required><Select required value={f.provider_count} onChange={set("provider_count")} options={PROVIDER_COUNTS} placeholder="Choose" /></Field>
        <Field label="PM / EHR system" required><Select required value={f.pm_system} onChange={set("pm_system")} options={PM_SYSTEMS} placeholder="Choose" /></Field>
        <Field label="Create a password" required hint="At least 10 characters"><Input required type="password" value={f.password} onChange={set("password")} autoComplete="new-password" /></Field>
      </div>
      <Checkbox checked={f.terms} onChange={set("terms")} label={<>I agree to the <a href="/terms" target="_blank">Terms of Service</a> and <a href="/privacy" target="_blank">Privacy Policy</a>.</>} />
      <Checkbox checked={f.consent} onChange={set("consent")} label={CONTACT_CONSENT_TEXT} />
      <Button type="submit" loading={busy} className="w-full py-3 text-base">Start my free audit</Button>
      <p className="text-center text-xs text-slate-500">No patient data is uploaded until you sign a Business Associate Agreement.</p>
    </form>
  );
}

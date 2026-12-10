import { useState, type FormEvent } from "react";
import { useNavigate } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { consentGiven, storedUtm } from "@/lib/tracking";
import { CONTACT_CONSENT_TEXT, PM_SYSTEMS, PROVIDER_COUNTS, SPECIALTIES } from "@/lib/constants";
import { z } from "zod";
import { Alert, Button, Checkbox, Field, Input, PasswordInput, Select } from "@/components/ui";
import { Turnstile, useTurnstileSiteKey } from "@/components/Turnstile";
import { PASSWORD_MIN_LENGTH } from "@/lib/security-policy";

const schema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(255),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+()\-.\s]{7,20}$/, "Enter a valid phone number.")
    .refine(
      (v) => (v.match(/\d/g) ?? []).length >= 10,
      "Enter a phone number with at least 10 digits.",
    ),
  practice_name: z.string().trim().min(2, "Enter your practice name.").max(150),
  specialty: z.string().min(1, "Choose a specialty."),
  provider_count: z.string().min(1, "Choose the number of providers."),
  pm_system: z.string().min(1, "Choose your PM / EHR system."),
  password: z.string().min(PASSWORD_MIN_LENGTH, "Use at least 12 characters.").max(128),
  terms: z.literal(true, { message: "Please agree to the terms and privacy policy." }),
});

/** Short lead form (PRD 12.1 /free-audit): creates the account, the practice and the CRM lead. */
export function SignupForm({ compact }: { compact?: boolean }) {
  const nav = useNavigate();
  const TURNSTILE_SITE_KEY = useTurnstileSiteKey();
  const [f, setF] = useState({
    full_name: "",
    email: "",
    phone: "",
    practice_name: "",
    specialty: "",
    provider_count: "",
    pm_system: "",
    password: "",
    terms: false,
    consent: false,
  });
  const [err, setErr] = useState<string | null>(null);
  const [fe, setFe] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const [exists, setExists] = useState(false);
  const [busy, setBusy] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const set =
    (k: keyof typeof f) => (e: { target: { value: string; checked?: boolean; type?: string } }) =>
      setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    const parsed = schema.safeParse(f);
    if (!parsed.success) {
      const m: Record<string, string> = {};
      for (const i of parsed.error.issues) {
        const k = String(i.path[0]);
        if (!m[k]) m[k] = i.message;
      }
      setFe(m);
      return setErr("Please fix the highlighted fields.");
    }
    setFe({});
    if (TURNSTILE_SITE_KEY && !captcha) return setErr("Please complete the security check.");
    setBusy(true);
    const check = await fetch("/api/signup-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: captcha }),
    })
      .then((r) => r.json() as Promise<{ ok?: boolean }>)
      .catch(() => ({ ok: false }));
    if (!check.ok) {
      setBusy(false);
      setResetKey((n) => n + 1);
      return setErr("Please try again in a few minutes.");
    }
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.password,
      options: {
        captchaToken: captcha ?? undefined,
        emailRedirectTo: `${window.location.origin}/app/onboarding`,
        data: {
          full_name: f.full_name.trim(),
          phone: f.phone.trim(),
          practice_name: f.practice_name.trim(),
          specialty: f.specialty,
          provider_count: parseInt(f.provider_count, 10) || null,
          provider_count_range: f.provider_count || null,
          pm_system: f.pm_system,
          utm: { ...storedUtm(), ad_consent: consentGiven() ? "yes" : "no" },
          terms_accepted: f.terms,
          contact_consent: f.consent,
          contact_consent_text: f.consent ? CONTACT_CONSENT_TEXT : null,
        },
      },
    });
    setBusy(false);
    if (error) return setErr(errorText(error));
    if (data.session) return nav("/app/onboarding");
    // An existing email comes back with no identities and no email is sent.
    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      setExists(true);
      return;
    }
    setSent(true);
  };

  if (exists) {
    return (
      <Alert kind="info" title="You already have an account">
        An account with {f.email} already exists, so no new activation email was sent. Please{" "}
        <a href="/login" className="font-semibold underline">
          sign in
        </a>
        , or use "Forgot password" on the sign-in page if you can't remember it.
      </Alert>
    );
  }
  if (sent) {
    return (
      <Alert kind="success" title="Check your email">
        We sent a verification link to {f.email}. Open it to continue setting up your free audit. If
        it isn't in your inbox within a few minutes, check your spam folder.
      </Alert>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      {err && <Alert kind="error">{err}</Alert>}
      <div className={`grid gap-4 ${compact ? "" : "sm:grid-cols-2"}`}>
        <Field label="Your name" required error={fe["full_name"]}>
          <Input required value={f.full_name} onChange={set("full_name")} autoComplete="name" />
        </Field>
        <Field label="Work email" required error={fe["email"]}>
          <Input
            required
            type="email"
            value={f.email}
            onChange={set("email")}
            autoComplete="email"
          />
        </Field>
        <Field label="Phone" required error={fe["phone"]}>
          <Input required type="tel" value={f.phone} onChange={set("phone")} autoComplete="tel" />
        </Field>
        <Field label="Practice name" required error={fe["practice_name"]}>
          <Input
            required
            value={f.practice_name}
            onChange={set("practice_name")}
            autoComplete="organization"
          />
        </Field>
        <Field label="Specialty" required error={fe["specialty"]}>
          <Select
            required
            value={f.specialty}
            onChange={set("specialty")}
            options={SPECIALTIES}
            placeholder="Choose"
          />
        </Field>
        <Field label="Number of providers" required error={fe["provider_count"]}>
          <Select
            required
            value={f.provider_count}
            onChange={set("provider_count")}
            options={PROVIDER_COUNTS}
            placeholder="Choose"
          />
        </Field>
        <Field label="PM / EHR system" required error={fe["pm_system"]}>
          <Select
            required
            value={f.pm_system}
            onChange={set("pm_system")}
            options={PM_SYSTEMS}
            placeholder="Choose"
          />
        </Field>
        <Field
          label="Create a password"
          required
          hint="At least 12 characters"
          error={fe["password"]}
        >
          <PasswordInput
            required
            minLength={PASSWORD_MIN_LENGTH}
            value={f.password}
            onChange={set("password")}
            autoComplete="new-password"
          />
        </Field>
      </div>
      <Checkbox
        checked={f.terms}
        onChange={set("terms")}
        label={
          <>
            I agree to the{" "}
            <a href="/terms" target="_blank">
              Terms of Service
            </a>{" "}
            and{" "}
            <a href="/privacy" target="_blank">
              Privacy Policy
            </a>
            .
          </>
        }
      />
      {fe["terms"] && (
        <p className="text-sm text-red-700" role="alert">
          {fe["terms"]}
        </p>
      )}
      <Checkbox checked={f.consent} onChange={set("consent")} label={CONTACT_CONSENT_TEXT} />
      <Turnstile flow="signup" onToken={setCaptcha} resetKey={resetKey} />
      <Button type="submit" loading={busy} className="w-full py-3 text-base">
        Start my free audit
      </Button>
      <p className="text-center text-sm text-slate-500">
        No patient data is uploaded until you sign a Business Associate Agreement.
      </p>
    </form>
  );
}

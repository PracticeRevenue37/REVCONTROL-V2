import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { syncCrm } from "@/lib/crm";
import { SiteHeader, fieldClass, labelClass, primaryBtn, friendlyAuthError } from "@/components/SiteHeader";

const TITLE = "Get Your Free Billing Audit | RCM Audit Platform";
const DESC = "Sign up for a free AI-assisted billing and revenue audit. Results in 30 minutes.";

export const Route = createFileRoute("/free-audit")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FreeAudit,
});

const TERMS_TEXT = "I agree to the Terms of Service and Privacy Policy";
const CONTACT_TEXT = "I agree to be contacted by phone, text, and email about my audit";
const SPECIALTIES = ["Dermatology", "Other"];
const PM_SYSTEMS = ["ModMed", "Nextech", "eClinicalWorks", "athenahealth", "AdvancedMD", "Kareo/Tebra", "Other"];
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "gclid", "fbclid"] as const;

const schema = z.object({
  full_name: z.string().trim().min(1, "Please enter your full name.").max(100),
  email: z.string().trim().email("Please enter a valid email address.").max(255),
  password: z.string().min(8, "Password must be at least 8 characters.").max(72),
  phone: z.string().trim().min(7, "Please enter a valid phone number.").max(30),
  practice_name: z.string().trim().min(1, "Please enter your practice name.").max(150),
  specialty: z.string().refine((v) => SPECIALTIES.includes(v), "Please choose a specialty."),
  provider_count: z.coerce.number().int("Enter a whole number.").min(1, "Enter at least 1 provider.").max(10000),
  pm_system: z.string().refine((v) => PM_SYSTEMS.includes(v), "Please choose your PM/EHR system."),
  terms: z.literal(true, { message: "Please accept the Terms of Service and Privacy Policy." }),
  contact: z.literal(true, { message: "Please agree to be contacted about your audit." }),
});

function FreeAudit() {
  const navigate = useNavigate();
  const [utm, setUtm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const found: Record<string, string> = {};
    for (const k of UTM_KEYS) {
      const v = params.get(k);
      if (v) found[k] = v.slice(0, 500);
    }
    setUtm(found);
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const parsed = schema.safeParse({
      full_name: fd.get("full_name"),
      email: fd.get("email"),
      password: fd.get("password"),
      phone: fd.get("phone"),
      practice_name: fd.get("practice_name"),
      specialty: fd.get("specialty"),
      provider_count: fd.get("provider_count"),
      pm_system: fd.get("pm_system"),
      terms: fd.get("terms") === "on",
      contact: fd.get("contact") === "on",
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the form.");
      return;
    }
    const d = parsed.data;
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: d.email,
      password: d.password,
      options: {
        emailRedirectTo: `${window.location.origin}/app`,
        data: {
          full_name: d.full_name,
          phone: d.phone,
          practice_name: d.practice_name,
          specialty: d.specialty,
          provider_count: d.provider_count,
          pm_system: d.pm_system,
          utm,
          terms_accepted: true,
          contact_consent: true,
          contact_consent_text: CONTACT_TEXT,
        },
      },
    });
    setBusy(false);
    if (error) {
      setError(friendlyAuthError(error.message));
      return;
    }
    if (data.session) { syncCrm(); navigate({ to: "/app" }); }
    else setCheckEmail(true);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-12 lg:grid-cols-2 lg:py-16">
        <section>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Get your free billing audit</h1>
          <p className="mt-5 text-lg text-muted-foreground sm:text-xl">
            Create your account, upload your billing reports, and get a clear revenue audit in about 30 minutes.
          </p>
          <ul className="mt-8 space-y-3 text-lg">
            <li>✓ No cost, no obligation</li>
            <li>✓ Works with your existing PM/EHR reports</li>
            <li>✓ Plain-language findings you can act on</li>
          </ul>
        </section>

        <section className="rounded-lg border border-border bg-card p-6 sm:p-8">
          {checkEmail ? (
            <div className="py-8 text-center">
              <h2 className="text-2xl font-semibold">Check your email</h2>
              <p className="mt-3 text-lg text-muted-foreground">
                We sent you a confirmation link. Click it to finish creating your account.
              </p>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="space-y-5">
              <Field label="Full name" name="full_name" autoComplete="name" />
              <Field label="Email" name="email" type="email" autoComplete="email" />
              <Field label="Password" name="password" type="password" autoComplete="new-password" />
              <Field label="Phone" name="phone" type="tel" autoComplete="tel" />
              <Field label="Practice name" name="practice_name" autoComplete="organization" />
              <div className="grid gap-5 sm:grid-cols-2">
                <Select label="Specialty" name="specialty" options={SPECIALTIES} />
                <Field label="Number of providers" name="provider_count" type="number" min={1} />
              </div>
              <Select label="PM/EHR system" name="pm_system" options={PM_SYSTEMS} />

              <Check name="terms" text={TERMS_TEXT} />
              <Check name="contact" text={CONTACT_TEXT} />

              {error && (
                <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-base text-destructive">
                  {error}
                </p>
              )}
              <button type="submit" disabled={busy} className={primaryBtn}>
                {busy ? "Creating your account…" : "Get my free audit"}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}

function Field(props: { label: string; name: string; type?: string; autoComplete?: string; min?: number }) {
  return (
    <div>
      <label htmlFor={props.name} className={labelClass}>{props.label}</label>
      <input id={props.name} name={props.name} type={props.type ?? "text"} autoComplete={props.autoComplete} min={props.min} required className={fieldClass} />
    </div>
  );
}

function Select({ label, name, options }: { label: string; name: string; options: string[] }) {
  return (
    <div>
      <label htmlFor={name} className={labelClass}>{label}</label>
      <select id={name} name={name} required defaultValue="" className={fieldClass}>
        <option value="" disabled>Select…</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

function Check({ name, text }: { name: string; text: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-base">
      <input type="checkbox" name={name} required className="mt-1 h-5 w-5 shrink-0 accent-primary" />
      <span>{text}</span>
    </label>
  );
}

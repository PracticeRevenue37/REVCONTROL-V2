import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { STEP_KEYS, fetchStatus, isComplete, useOrgContext, type OnboardingStatus } from "@/lib/onboarding";
import { AppShell, ErrorMsg, btnOutline } from "@/components/onboarding/ui";
import { BaaPanel } from "@/components/onboarding/BaaPanel";
import { LocationsStep, PayersStep, ProfileStep, ProvidersStep, UploadStep } from "@/components/onboarding/steps";

const TITLE = "Practice setup | RCM Audit Platform";
const DESC = "Set up your practice profile, locations, providers, payers and BAA.";

export const Route = createFileRoute("/app/onboarding")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Onboarding,
});

const STEP_TITLES = ["Practice profile", "Locations", "Providers", "Main payers", "Business Associate Agreement", "Upload"];

function Onboarding() {
  const navigate = useNavigate();
  const ctx = useOrgContext();
  const [status, setStatus] = useState<OnboardingStatus | null>(null);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    fetchStatus().then((r) => {
      if ("error" in r) return setError(r.error ?? null);
      setStatus(r.status);
      const first = STEP_KEYS.findIndex((k) => !r.status[k]);
      setStep(first === -1 ? STEP_KEYS.length - 1 : first);
    });
  }, []);

  async function next() {
    const r = await fetchStatus();
    if ("status" in r && r.status) setStatus(r.status);
    if (step < STEP_KEYS.length - 1) {
      setStep(step + 1);
      window.scrollTo({ top: 0 });
    }
  }

  async function finish() {
    const r = await fetchStatus();
    if ("status" in r && r.status) {
      setStatus(r.status);
      if (isComplete(r.status)) return navigate({ to: "/app" });
    }
    setFinished(true);
  }

  if (error || ctx.state === "error")
    return <AppShell><ErrorMsg msg={error ?? (ctx.state === "error" ? ctx.message : null)} /></AppShell>;
  if (!status || ctx.state !== "ready") return <AppShell><p className="text-lg text-muted-foreground">Loading…</p></AppShell>;

  const pct = Math.round(((step + 1) / STEP_KEYS.length) * 100);
  const props = { orgId: ctx.orgId, canEdit: ctx.canEdit, onDone: next };

  return (
    <AppShell>
      <h1 className="text-3xl font-bold">Set up your practice</h1>
      <p className="mt-2 text-lg text-muted-foreground">Step {step + 1} of {STEP_KEYS.length}: {STEP_TITLES[step]}</p>

      <div className="mt-6">
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
        <ol className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {STEP_TITLES.map((t, i) => {
            const done = status[STEP_KEYS[i]!];
            const reachable = i <= step || done || STEP_KEYS.slice(0, i).every((k) => status[k]);
            return (
              <li key={t}>
                <button
                  disabled={!reachable}
                  onClick={() => setStep(i)}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm ${
                    i === step ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:bg-accent disabled:opacity-40 disabled:hover:bg-transparent"
                  }`}
                >
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${done ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                    {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className="truncate">{t}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <section className="mt-8 rounded-lg border border-border p-6">
        <h2 className="mb-5 text-2xl font-semibold">{STEP_TITLES[step]}</h2>
        {finished ? (
          <p className="text-lg">Thanks — your practice setup is saved. We'll let you know when the upload center is ready.</p>
        ) : (
          <>
            {step === 0 && <ProfileStep {...props} />}
            {step === 1 && <LocationsStep {...props} />}
            {step === 2 && <ProvidersStep {...props} />}
            {step === 3 && <PayersStep {...props} />}
            {step === 4 && (
              <div className="space-y-5">
                <p className="text-sm text-muted-foreground">
                  You can also open this agreement any time at <Link to="/app/baa" className="text-primary underline">the BAA page</Link>.
                </p>
                <BaaPanel canEdit={ctx.canEdit} onSigned={() => fetchStatus().then((r) => "status" in r && r.status && setStatus(r.status))} />
                <div className="flex justify-end border-t border-border pt-5">
                  <button className={btnOutline} onClick={next}>Continue</button>
                </div>
              </div>
            )}
            {step === 5 && <UploadStep onDone={finish} />}
          </>
        )}
      </section>
      {step > 0 && !finished && (
        <button className="mt-4 text-base font-medium text-primary hover:underline" onClick={() => setStep(step - 1)}>
          ← Back
        </button>
      )}
    </AppShell>
  );
}

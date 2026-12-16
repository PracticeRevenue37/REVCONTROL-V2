import { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "@/lib/router-compat";
import { CheckCircle2, Download } from "lucide-react";
import { downloadProtected, errorText, invoke, rpc } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { currentBaa } from "@/lib/baa-current";
import { formatBaaDateTime } from "@/lib/format";
import { Alert, Button, Card, LinkButton, Loadable, PageHeader } from "@/components/ui";
import { PracticeProfileForm } from "@/components/practice/PracticeProfileForm";
import { LocationsEditor } from "@/components/practice/LocationsEditor";
import { ProvidersEditor } from "@/components/practice/ProvidersEditor";
import { StaffEditor } from "@/components/practice/StaffEditor";
import { UploadCenter } from "@/components/upload/UploadCenter";
import { TemplatesDropdown } from "@/components/upload/TemplatesDropdown";
import { QuestionnaireForm } from "./Questionnaire";
import Baa from "./Baa";
import { BookingPicker } from "@/components/booking/BookingPicker";
import { UpcomingCall } from "@/components/booking/UpcomingCall";

const STEPS = [
  ["profile", "Practice profile"],
  ["locations", "Locations"],
  ["providers", "Providers"],
  ["baa", "BAA"],
  ["upload", "Upload"],
  ["questionnaire", "Questionnaire"],
  ["run", "Run"],
] as const;
type Step = (typeof STEPS)[number][0];
type ActiveStep = Step | "complete";

/** Setup wizard: profile -> locations -> providers -> BAA -> upload -> questionnaire -> run. Resumable (PRD 12.2). */
export default function Onboarding() {
  const nav = useNavigate();
  const [q, setQ] = useSearchParams();
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const templatesTriggerRef = useRef<HTMLDivElement | null>(null);
  const status = useAsync(() => rpc<Record<string, boolean>>("onboarding_status"), []);
  const { ctx } = useAuth();
  const supplemental = useAsync(async () => {
    if (!ctx?.org_id) return false;
    const { data, error } = await supabase.rpc("supplemental_audit_enabled" as never, { p_org: ctx.org_id } as never);
    if (error?.code === "PGRST202") return false;
    if (error) throw error;
    return data === true;
  }, [ctx?.org_id]);
  // Soft launch: while real uploads are closed, onboarding ends at the BAA.
  const uploads = useAsync(() => rpc<boolean>("uploads_open"), []);
  const closed = uploads.data === false;
  const steps = closed ? STEPS.slice(0, 4) : STEPS;
  const allDone = closed && steps.every(([k]) => status.data?.[k]);
  const firstOpen: ActiveStep =
    steps.find(([k]) => status.data && !status.data[k])?.[0] ?? (closed ? "complete" : "run");
  const requested = q.get("step") as ActiveStep | null;
  const visibleKeys = new Set<string>(steps.map(([k]) => k));
  const step: ActiveStep =
    requested && visibleKeys.has(requested)
      ? requested
      : closed && allDone
        ? "complete"
        : firstOpen;
  const go = (s: Step) => setQ({ step: s });
  const idx = steps.findIndex(([k]) => k === step);
  const next = () => {
    status.reload(true);
    if (idx >= 0 && idx < steps.length - 1) go(steps[idx + 1][0]);
  };
  // Leaving the Providers step with none entered means "add them from my claim files".
  const leaveProviders = async (hasProviders: boolean) => {
    // shortcut: the choice is remembered only once migration 0192 is applied; before that the step stays unticked as it did.
    if (!hasProviders) await rpc("defer_providers_step").catch(() => undefined);
    next();
  };
  const done = steps.filter(([k]) => status.data?.[k]).length;
  const STEPS_SHOWN = steps;
  const openTemplates = () => {
    templatesTriggerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTemplatesOpen(true);
  };

  return (
    <div data-onboarding-step={step}>
      <PageHeader
        title="Set up your free audit"
        subtitle="You can leave and come back at any time; your progress is saved."
      />
      <div className="mb-6">
        <div className="h-2 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full bg-brand-600 transition-all"
            style={{ width: `${(done / STEPS_SHOWN.length) * 100}%` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <ol data-tour="setup-steps" className="flex flex-wrap gap-2 text-sm">
            {STEPS_SHOWN.map(([k, label], i) => (
              <li key={k}>
                <button
                  onClick={() => go(k)}
                  className={`flex items-center gap-1 rounded-full px-3 py-1 ${k === step ? "bg-brand-700 text-white" : status.data?.[k] ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}
                >
                  {status.data?.[k] && k !== step && <CheckCircle2 className="h-3 w-3" />}
                  {i + 1}. {label}
                </button>
              </li>
            ))}
          </ol>
          {!closed && step === "upload" && (
            <TemplatesDropdown
              open={templatesOpen}
              onOpenChange={setTemplatesOpen}
              triggerRef={templatesTriggerRef}
              supplementalEnabled={supplemental.data === true}
            />
          )}
        </div>
      </div>
      <Loadable state={status}>
        {(s) => (
          <>
            {allDone && step !== "complete" && (
              <div className="mb-4" data-onboarding-complete>
                <Alert kind="success">
                  Setup complete. Next step: our team will contact you to schedule your audit.
                </Alert>
              </div>
            )}
            {step === "complete" && <OnboardingComplete />}
            {step === "profile" && (
              <Card
                title="Practice profile"
                subtitle="Group NPI and Tax ID last 4 identify your practice"
              >
                <PracticeProfileForm onSaved={next} />
              </Card>
            )}
            {step === "locations" && (
              <Card title="Locations" subtitle="Where your providers see patients">
                <LocationsEditor suggest onChange={() => status.reload(true)} />
                <StepNav onNext={next} ok={s.locations} />
              </Card>
            )}
            {step === "providers" && (
              <div className="space-y-6">
                <Card
                  title="Providers (optional)"
                  subtitle="Add them now, or skip and we'll add them from your claim files"
                >
                  <ProvidersEditor onChange={() => status.reload(true)} />
                </Card>
                <Card
                  title="Staff (optional)"
                  subtitle="For exclusion screening of non-provider staff. You can add or edit staff later in Settings."
                >
                  <StaffEditor />
                  <Button
                    variant="ghost"
                    className="mt-3"
                    onClick={() => leaveProviders(s.providers)}
                  >
                    I'll add staff later
                  </Button>
                </Card>
                <StepNav
                  onNext={() => leaveProviders(s.providers)}
                  ok={s.providers}
                  skipLabel="Skip – we'll add providers from your claim files"
                />
              </div>
            )}
            {step === "baa" && (
              <Baa
                embedded
                redirectLabel={closed ? "Taking you to your dashboard" : undefined}
                onSigned={
                  closed
                    ? () => {
                        status.reload(true);
                        nav("/app");
                      }
                    : next
                }
              />
            )}
            {!closed && step === "upload" && (
              <div>
                <UploadCenter
                  compact
                  onChange={() => status.reload(true)}
                  onOpenTemplates={openTemplates}
                />
                <StepNav onNext={next} ok={s.upload} />
              </div>
            )}
            {!closed && step === "questionnaire" && (
              <Card title="Workflow questions">
                <QuestionnaireForm onDone={next} />
              </Card>
            )}
            {!closed && step === "run" && (
              <RunStep status={s} onStarted={(id) => nav(`/app/audits/${id}/status`)} />
            )}
          </>
        )}
      </Loadable>
    </div>
  );
}

/** Optional last step: pick a 30-minute onboarding call, or skip. Never blocks setup. */
function OnboardingCall() {
  const [state, setState] = useState<"ask" | "booking" | "skipped" | "booked">("ask");
  if (state === "skipped") return null;
  if (state === "booked") return <div className="mb-4"><UpcomingCall justBooked /></div>;
  return (
    <div className="mb-4" data-onboarding-call>
      <Card title="Book your onboarding call" subtitle="Optional: a 30-minute call with our team. Times are in Eastern Time.">
        {state === "booking" ? (
          <BookingPicker defaultTopic="onboarding call" onDone={() => setState("booked")} />
        ) : (
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => setState("booking")}>Choose a time</Button>
            <Button variant="ghost" onClick={() => setState("skipped")}>Skip for now</Button>
          </div>
        )}
        {state === "booking" && (
          <div className="mt-3"><Button variant="ghost" onClick={() => setState("skipped")}>Skip for now</Button></div>
        )}
      </Card>
    </div>
  );
}

function OnboardingComplete() {
  const { ctx } = useAuth();
  const [downloading, setDownloading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const canDownload = ctx?.role === "practice_owner" || ctx?.role === "admin";
  const details = useAsync(async () => {
    if (!ctx?.org_id) return null;
    const [orgRes, baaRes] = await Promise.all([
      supabase.from("organizations").select("name,timezone").eq("id", ctx.org_id).maybeSingle(),
      supabase
        .from("baa_agreements")
        .select("id,baa_version,signer_name,signer_title,signed_at")
        .eq("org_id", ctx.org_id)
        .order("signed_at"),
    ]);
    const org = orgRes.data as { name: string | null; timezone: string | null } | null;
    const agreements = (baaRes.data ?? []) as {
      id: string;
      baa_version: string;
      signer_name: string;
      signer_title: string | null;
      signed_at: string;
    }[];
    return { org, agreement: currentBaa(agreements) ?? null };
  }, [ctx?.org_id]);
  const agreement = details.data?.agreement ?? null;
  const displayZone = details.data?.org?.timezone || "UTC";
  const download = async () => {
    if (!agreement) return;
    setDownloading(true);
    setErr(null);
    try {
      await downloadProtected("baa-download", { agreement_id: agreement.id }, "Signed-BAA.pdf");
    } catch (e) {
      setErr(
        errorText(e) === "Access removed"
          ? "Access removed"
          : "Could not download the signed BAA. Please verify your identity and try again.",
      );
    } finally {
      setDownloading(false);
    }
  };
  return (
    <div data-onboarding-complete>
      <OnboardingCall />
      <Card
        title="Setup complete"
        subtitle="Your practice details and Business Associate Agreement are saved."
      >
        <ul className="space-y-2 text-sm">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Practice profile saved
              {details.data?.org?.name ? ` (${details.data.org.name})` : ""}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>Locations and providers set up</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              {agreement
                ? `Business Associate Agreement (version ${agreement.baa_version}) signed by ${agreement.signer_name} on ${formatBaaDateTime(agreement.signed_at, displayZone)}`
                : "Business Associate Agreement signed"}
            </span>
          </li>
        </ul>
        <p className="mt-4 text-sm text-ink-muted">
          Next step: our team will contact you to schedule your audit once file uploads open.
        </p>
        {err && (
          <div className="mt-3">
            <Alert kind="error">{err}</Alert>
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <LinkButton to="/app">Go to dashboard</LinkButton>
          {canDownload && agreement ? (
            <Button variant="secondary" loading={downloading} onClick={download}>
              <Download className="h-4 w-4" />
              Download signed BAA
            </Button>
          ) : (
            <LinkButton to="/app/baa" variant="secondary">
              Download signed BAA
            </LinkButton>
          )}
        </div>
      </Card>
    </div>
  );
}

function StepNav({
  onNext,
  ok,
  skipLabel = "Skip for now",
}: {
  onNext: () => void;
  ok: boolean;
  skipLabel?: string;
}) {
  return (
    <div className="mt-4 flex justify-end">
      <Button data-tour="step-continue" onClick={onNext} variant={ok ? "primary" : "secondary"}>
        {ok ? "Continue" : skipLabel}
      </Button>
    </div>
  );
}

export function RunStep({
  status,
  onStarted,
}: {
  status: Record<string, boolean>;
  onStarted: (id: string) => void;
}) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      // start-audit checks owner/BAA/files/duplicates server-side and hands the run to run-audit.
      const res = await invoke<{ run_id: string }>("start-audit", {});
      onStarted(res.run_id);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/already running/i.test(msg)) {
        const { data } = await supabase
          .from("audit_runs")
          .select("id")
          .eq("tier", 1)
          .in("status", ["queued", "running", "scoring"])
          .order("created_at", { ascending: false })
          .limit(1);
        if (data?.[0]?.id) {
          onStarted(data[0].id);
          return;
        }
      }
      setErr(
        /service is not available/i.test(msg)
          ? "Audit processing isn't switched on yet for your practice. Please contact support."
          : msg,
      );
      setBusy(false);
    }
  };
  const ready = status.profile && status.providers && status.baa && status.upload;
  return (
    <Card title="Run my audit">
      <p className="text-sm text-slate-600">
        We run 12 checks on your data. Most reports are ready in about 30 minutes. If our team does
        a final quality check, it can take up to 1 business day. We'll email you when it's ready.
      </p>
      {!status.questionnaire && (
        <div className="mt-3">
          <Alert kind="info">
            Tip: answer the workflow questions first for a more accurate front-end workflow score.
          </Alert>
        </div>
      )}
      {!ready && (
        <div className="mt-3" data-tour="run-warning">
          <Alert kind="warning">
            Finish the practice profile, providers, BAA and the required uploads first.
          </Alert>
        </div>
      )}
      {err && (
        <div className="mt-3">
          <Alert kind="error">{err}</Alert>
        </div>
      )}
      <Button
        className="mt-4 px-6 py-3 text-base"
        onClick={run}
        loading={busy}
        disabled={!ready}
        hint="Finish the steps above first"
      >
        Run my audit
      </Button>
    </Card>
  );
}

import { useState } from "react";
import { useNavigate, useSearchParams } from "@/lib/router-compat";
import { CheckCircle2 } from "lucide-react";
import { invoke, rpc } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { Alert, Button, Card, Loadable, PageHeader } from "@/components/ui";
import { PracticeProfileForm } from "@/components/practice/PracticeProfileForm";
import { LocationsEditor } from "@/components/practice/LocationsEditor";
import { ProvidersEditor } from "@/components/practice/ProvidersEditor";
import { PayersEditor } from "@/components/practice/PayersEditor";
import { StaffEditor } from "@/components/practice/StaffEditor";
import { UploadCenter } from "@/components/upload/UploadCenter";
import { QuestionnaireForm } from "./Questionnaire";
import Baa from "./Baa";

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

/** Setup wizard: profile -> locations -> providers -> BAA -> upload -> questionnaire -> run. Resumable (PRD 12.2). */
export default function Onboarding() {
  const nav = useNavigate();
  const [q, setQ] = useSearchParams();
  const status = useAsync(() => rpc<Record<string, boolean>>("onboarding_status"), []);
  // Soft launch: while real uploads are closed, onboarding ends at the BAA.
  const uploads = useAsync(() => rpc<boolean>("uploads_open"), []);
  const closed = uploads.data === false;
  const steps = closed ? STEPS.slice(0, 4) : STEPS;
  const allDone = closed && steps.every(([k]) => status.data?.[k]);
  const firstOpen =
    steps.find(([k]) => status.data && !status.data[k])?.[0] ?? (closed ? "baa" : "run");
  const step = (q.get("step") as Step | null) ?? firstOpen;
  const go = (s: Step) => setQ({ step: s });
  const idx = steps.findIndex(([k]) => k === step);
  const next = () => {
    status.reload(true);
    if (idx >= 0 && idx < steps.length - 1) go(steps[idx + 1][0]);
  };
  const done = steps.filter(([k]) => status.data?.[k]).length;
  const STEPS_SHOWN = steps;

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
        <ol data-tour="setup-steps" className="mt-3 flex flex-wrap gap-2 text-sm">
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
      </div>
      <Loadable state={status}>
        {(s) => (
          <>
            {allDone && (
              <div className="mb-4" data-onboarding-complete>
                <Alert kind="success">
                  Setup complete. Next step: our team will contact you to schedule your audit.
                </Alert>
              </div>
            )}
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
                <LocationsEditor onChange={() => status.reload(true)} />
                <StepNav onNext={next} ok={s.locations} />
              </Card>
            )}
            {step === "providers" && (
              <div className="space-y-6">
                <Card title="Providers" subtitle="Name, NPI and specialty for everyone who bills">
                  <ProvidersEditor onChange={() => status.reload(true)} />
                </Card>
                <Card
                  title="Main payers"
                  subtitle="Add your main payers, or they will be added from your uploads"
                >
                  <PayersEditor />
                </Card>
                <Card
                  title="Staff (optional)"
                  subtitle="For exclusion screening of non-provider staff"
                >
                  <StaffEditor />
                </Card>
                <StepNav onNext={next} ok={s.providers} />
              </div>
            )}
            {step === "baa" && (
              <Baa embedded onSigned={closed ? () => status.reload(true) : next} />
            )}
            {!closed && step === "upload" && (
              <div>
                <UploadCenter compact onChange={() => status.reload(true)} />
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

function StepNav({ onNext, ok }: { onNext: () => void; ok: boolean }) {
  return (
    <div className="mt-4 flex justify-end">
      <Button data-tour="step-continue" onClick={onNext} variant={ok ? "primary" : "secondary"}>
        {ok ? "Continue" : "Skip for now"}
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

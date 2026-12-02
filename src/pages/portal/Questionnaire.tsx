import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { Alert, Button, Card, Loadable, PageHeader } from "@/components/ui";
import {
  getWorkflowSelectionRule,
  normalizeWorkflowAnswers,
  serializeWorkflowAnswers,
  toggleWorkflowOption,
  type WorkflowAnswersMap,
} from "@/lib/workflow-questions";

type Q = {
  id: string;
  position: number;
  question: string;
  options: { value: string; label: string; points: number }[];
  multi_select?: boolean;
  exclusive_values?: string[];
};

/** Workflow questionnaire (Appendix A + revenue-cycle operations). */
export function QuestionnaireForm({ onDone }: { onDone?: () => void }) {
  const { ctx } = useAuth();
  const qs = useAsync(async () => {
    const [q, a] = await Promise.all([
      supabase.from("questionnaire_questions").select("*").order("position"),
      supabase
        .from("questionnaire_responses")
        .select("answers")
        .eq("org_id", ctx!.org_id)
        .maybeSingle(),
    ]);
    if (q.error) throw q.error;
    const questions = q.data as Q[];
    const rawAnswers = (a.data?.answers ?? {}) as WorkflowAnswersMap;
    return { questions, answers: normalizeWorkflowAnswers(questions, rawAnswers) };
  }, [ctx?.org_id]);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (qs.data) setAnswers(qs.data.answers);
  }, [qs.data]);
  const submit = async () => {
    if (!qs.data) return;
    setBusy(true);
    setMsg(null);
    const payload = serializeWorkflowAnswers(qs.data.questions, answers);
    const hasMulti = Object.values(payload).some((v) => Array.isArray(v));
    try {
      const score = await rpc<number>("submit_questionnaire", { p_answers: payload });
      setMsg({
        kind: "success",
        text: `Saved. Your front-end workflow risk score is ${score} out of 100 (higher = more risk).`,
      });
      onDone?.();
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      const text =
        hasMulti && /^Please answer question\(s\)/i.test(raw)
          ? "Saving multiple choices on one question needs the pending database update. Choose one option per question for now, or save again once the update is applied."
          : raw;
      setMsg({ kind: "error", text });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Loadable state={qs}>
      {({ questions }) => (
        <div className="space-y-4">
          {questions.map((q, qi) => {
            const rule = getWorkflowSelectionRule(q);
            const selected = answers[q.id] ?? [];
            const exclusiveLabels = rule.multiSelect
              ? q.options
                  .filter((o) => rule.exclusiveValues.includes(o.value))
                  .map((o) => `"${o.label}"`)
              : [];
            return (
              <fieldset
                key={q.id}
                data-tour={qi === 0 ? "question-first" : undefined}
                data-multi-select={rule.multiSelect ? "true" : "false"}
                className="rounded-md border border-slate-200 p-4"
              >
                <legend className="px-1 text-sm font-medium">
                  {q.position}. {q.question}
                </legend>
                {rule.multiSelect && (
                  <p className="mt-1 text-xs text-ink-muted">
                    Select all that apply.
                    {exclusiveLabels.length > 0
                      ? ` Choosing ${exclusiveLabels.join(" or ")} clears other choices.`
                      : ""}
                  </p>
                )}
                <div
                  className="mt-2 grid gap-2 sm:grid-cols-2"
                  data-tour={qi === 0 ? "question-options" : undefined}
                >
                  {q.options.map((o) => {
                    const checked = selected.includes(o.value);
                    return (
                      <label
                        key={o.value}
                        className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${checked ? "border-brand-600 bg-brand-50" : "border-slate-200"}`}
                      >
                        <input
                          type={rule.multiSelect ? "checkbox" : "radio"}
                          name={q.id}
                          value={o.value}
                          className="h-4 w-4 shrink-0"
                          checked={checked}
                          onChange={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [q.id]: toggleWorkflowOption(q, prev[q.id] ?? [], o.value),
                            }))
                          }
                        />
                        <span>{o.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <Button
            onClick={submit}
            loading={busy}
            disabled={questions.some((q) => (answers[q.id]?.length ?? 0) === 0)}
            hint="Answer every question to save"
          >
            Save answers
          </Button>
        </div>
      )}
    </Loadable>
  );
}

export default function Questionnaire() {
  return (
    <div>
      <PageHeader
        title="Workflow questions"
        subtitle="Quick questions about eligibility, prior authorization, rejections, fee schedules, A/R, write-offs, credentialing and coding"
      />
      <Card>
        <QuestionnaireForm />
      </Card>
    </div>
  );
}

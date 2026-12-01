import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { Alert, Button, Card, Loadable, PageHeader } from "@/components/ui";

type Q = {
  id: string;
  position: number;
  question: string;
  options: { value: string; label: string; points: number }[];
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
    return { questions: q.data as Q[], answers: (a.data?.answers ?? {}) as Record<string, string> };
  }, [ctx?.org_id]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (qs.data) setAnswers(qs.data.answers);
  }, [qs.data]);
  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const score = await rpc<number>("submit_questionnaire", { p_answers: answers });
      setMsg({
        kind: "success",
        text: `Saved. Your front-end workflow risk score is ${score} out of 100 (higher = more risk).`,
      });
      onDone?.();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Loadable state={qs}>
      {({ questions }) => (
        <div className="space-y-4">
          {questions.map((q, qi) => (
            <fieldset
              key={q.id}
              data-tour={qi === 0 ? "question-first" : undefined}
              className="rounded-md border border-slate-200 p-4"
            >
              <legend className="px-1 text-sm font-medium">
                {q.position}. {q.question}
              </legend>
              <div
                className="mt-2 grid gap-2 sm:grid-cols-2"
                data-tour={qi === 0 ? "question-options" : undefined}
              >
                {q.options.map((o) => (
                  <label
                    key={o.value}
                    className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${answers[q.id] === o.value ? "border-brand-600 bg-brand-50" : "border-slate-200"}`}
                  >
                    <input
                      type="radio"
                      name={q.id}
                      checked={answers[q.id] === o.value}
                      onChange={() => setAnswers({ ...answers, [q.id]: o.value })}
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <Button
            onClick={submit}
            loading={busy}
            disabled={questions.some((q) => !answers[q.id])}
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

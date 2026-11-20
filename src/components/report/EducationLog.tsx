import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { rpc, errorText } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { Alert, Button, Field, Input, Loadable, Modal, Select } from "@/components/ui";
import { date } from "@/lib/format";
import { Section } from "./common";

/** The existing provider-scoped RPC owns authorization; this panel never writes report findings. */
export function EducationLog({ runId, readOnly = false }: { runId: string; readOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState("");
  const [topic, setTopic] = useState("");
  const [sessionDate, setSessionDate] = useState("");
  const [trainer, setTrainer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const state = useAsync(async () => {
    const run = await supabase.from("audit_runs").select("org_id").eq("id", runId).single();
    if (run.error || !run.data) throw new Error("Education history is unavailable.");
    const [providers, sessions] = await Promise.all([
      supabase.from("providers").select("id,full_name").eq("org_id", run.data.org_id).order("full_name"),
      supabase.from("education_sessions").select("id,provider_id,topic,session_date,trainer")
        .eq("org_id", run.data.org_id).order("session_date", { ascending: false }),
    ]);
    if (providers.error || sessions.error) throw new Error("Education history is unavailable.");
    return { providers: providers.data ?? [], sessions: sessions.data ?? [] };
  }, [runId]);
  const save = async () => {
    if (readOnly || !provider || !topic.trim() || !sessionDate || !state.data?.providers.some((p) => p.id === provider)) return;
    setBusy(true); setError("");
    try {
      await rpc("log_education_session", { p_provider: provider, p_topic: topic.trim(), p_date: sessionDate,
        p_trainer: trainer.trim() || null, p_link: null, p_finding_ids: [] });
      await state.reload(true); setOpen(false); setTopic(""); setTrainer("");
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  return <Section title="Education log">
    <Loadable state={state}>{({ providers, sessions }) => <div className="space-y-3">
      {!readOnly && <Button variant="secondary" onClick={() => setOpen(true)} disabled={!providers.length}>Log session</Button>}
      {sessions.length ? <ul className="space-y-2">{sessions.map((session) => <li key={session.id}>
        <strong>{session.topic}</strong> · {providers.find((p) => p.id === session.provider_id)?.full_name ?? "Provider"} · {date(session.session_date)}
        {session.trainer ? ` · ${session.trainer}` : ""}
      </li>)}</ul> : <p>No education sessions recorded.</p>}
    </div>}</Loadable>
    <Modal open={open && !readOnly} onClose={() => setOpen(false)} title="Log education session" footer={<Button loading={busy} disabled={!provider || !topic.trim() || !sessionDate} onClick={() => void save()}>Save session</Button>}>
      <div className="space-y-3">
        {error && <Alert kind="error">{error}</Alert>}
        <Field label="Provider" required><Select value={provider} placeholder="Choose provider" onChange={(e) => setProvider(e.target.value)} options={(state.data?.providers ?? []).map((p) => [p.id, p.full_name])} /></Field>
        <Field label="Topic" required><Input value={topic} maxLength={200} onChange={(e) => setTopic(e.target.value)} /></Field>
        <Field label="Session date" required><Input type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} /></Field>
        <Field label="Trainer"><Input value={trainer} maxLength={120} onChange={(e) => setTrainer(e.target.value)} /></Field>
      </div>
    </Modal>
  </Section>;
}
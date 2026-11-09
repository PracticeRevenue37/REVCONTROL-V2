import { useState } from "react";
import { MessageSquarePlus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { FeatureGate } from "@/components/product/FeatureGate";
import {
  Alert,
  Button,
  Field,
  Input,
  Loadable,
  Modal,
  PageHeader,
  Textarea,
} from "@/components/ui";
import type { ReleaseNote } from "@/lib/product-operations";
export default function WhatsNew() {
  const notes = useAsync(async () => {
    const { data, error } = await supabase
      .from("release_notes")
      .select("*")
      .order("published_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return data as ReleaseNote[];
  }, []);
  const [open, setOpen] = useState(false),
    [subject, setSubject] = useState(""),
    [body, setBody] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<string | null>(null),
    [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await rpc("submit_product_feedback", { p_subject: subject, p_body: body });
      setOpen(false);
      setSubject("");
      setBody("");
      setMessage("Feedback sent. Your request is in Help & support.");
    } catch {
      setError("Feedback could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <PageHeader
        title="What's new"
        actions={
          <FeatureGate flag="feedback">
            <Button onClick={() => setOpen(true)}>
              <MessageSquarePlus className="h-4 w-4" />
              Feedback
            </Button>
          </FeatureGate>
        }
      />
      {message && <Alert kind="success">{message}</Alert>}
      <FeatureGate flag="release_notes">
        <Loadable state={notes}>
          {(rows) =>
            rows.length === 0 ? (
              <p className="text-ink-muted">No release notes yet.</p>
            ) : (
              <ol className="space-y-6">
                {rows.map((n) => (
                  <li key={n.id} className="border-b border-line pb-6">
                    <p className="text-sm text-ink-muted">
                      {n.version} · {new Date(n.published_at).toLocaleDateString()}
                    </p>
                    <h2 className="mt-2 text-xl font-semibold">{n.title}</h2>
                    <p className="mt-3 whitespace-pre-wrap break-words">{n.body}</p>
                  </li>
                ))}
              </ol>
            )
          }
        </Loadable>
      </FeatureGate>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Send feedback"
        footer={
          <Button
            onClick={send}
            loading={busy}
            disabled={!subject.trim() || !body.trim()}
            hint={!subject.trim() ? "Enter a subject" : "Write your feedback"}
          >
            Send feedback
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Subject">
            <Input maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field label="Feedback" hint="Do not include patient details.">
            <Textarea
              rows={5}
              maxLength={5000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </Field>
          {error && <Alert kind="error">{error}</Alert>}
        </div>
      </Modal>
    </div>
  );
}

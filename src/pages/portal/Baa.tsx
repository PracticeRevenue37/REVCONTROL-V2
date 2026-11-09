import { useEffect, useState } from "react";
import { useNavigate } from "@/lib/router-compat";
import { Download } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { downloadProtected, errorText, invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { BAA_VERSION } from "@/lib/constants";
import { dateTime } from "@/lib/format";
import { BAA_SECTIONS, BAA_TITLE } from "@/data/baa";
import { Alert, Button, Card, Checkbox, Field, Input, Loadable, PageHeader } from "@/components/ui";

type Signed = {
  id: string;
  baa_version: string;
  signer_name: string;
  signer_title: string | null;
  signed_at: string;
};

export function BaaDocument() {
  return (
    <div className="space-y-4 text-sm leading-relaxed text-slate-700">
      <h2 className="text-lg">{BAA_TITLE}</h2>
      {BAA_SECTIONS.map(([h, t]) => (
        <div key={h}>
          <div className="font-semibold text-slate-900">{h}</div>
          <p>{t}</p>
        </div>
      ))}
    </div>
  );
}

/** Scrollable BAA, name and title, checkbox, Sign. Uploads stay disabled until signed (PRD 12.2). */
export default function Baa({ embedded, onSigned }: { embedded?: boolean; onSigned?: () => void }) {
  const { ctx } = useAuth();
  const nav = useNavigate();
  const signed = useAsync(async () => {
    if (!ctx?.org_id) return [];
    const { data, error } = await supabase
      .from("baa_agreements")
      .select("id,baa_version,signer_name,signer_title,signed_at")
      .eq("org_id", ctx.org_id)
      .order("signed_at");
    if (error) throw error;
    return data as Signed[];
  }, [ctx?.org_id]);
  const [name, setName] = useState(ctx?.full_name ?? "");
  const [title, setTitle] = useState("");
  const [agree, setAgree] = useState(false);
  const [read, setRead] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [redirectIn, setRedirectIn] = useState<number | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (redirectIn === null) return;
    if (redirectIn <= 0) {
      if (onSigned) onSigned();
      else nav("/app/upload");
      return;
    }
    const t = setTimeout(() => setRedirectIn(redirectIn - 1), 1000);
    return () => clearTimeout(t);
  }, [redirectIn]);
  const sign = async () => {
    setBusy(true);
    setErr(null);
    try {
      const agreementId = await rpc<string>("sign_baa", {
        p_signer_name: name,
        p_signer_title: title,
        p_baa_version: BAA_VERSION,
      });
      // Save the signed PDF in the practice's private folder and queue the signer's email copy.
      if (agreementId)
        await invoke("baa-download", { action: "store", agreement_id: agreementId }).catch(
          () => null,
        );
      await signed.reload(true);
      setRedirectIn(3);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const current = signed.data?.find((s) => s.baa_version === BAA_VERSION);
  const canDownload = ctx?.role === "practice_owner" || ctx?.role === "admin";
  const [downloading, setDownloading] = useState(false);
  const download = async () => {
    if (!current) return;
    setDownloading(true);
    setErr(null);
    try {
      await downloadProtected("baa-download", { agreement_id: current.id }, "Signed-BAA.pdf");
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
    <div>
      {!embedded && (
        <PageHeader
          title="Business Associate Agreement"
          subtitle="Required before any upload"
          actions={
            current &&
            canDownload && (
              <Button variant="secondary" loading={downloading} onClick={download}>
                <Download className="h-4 w-4" />
                Download signed BAA (PDF)
              </Button>
            )
          }
        />
      )}
      {err && current && <Alert kind="error">{err}</Alert>}
      <Loadable state={signed}>
        {() =>
          current ? (
            <Card>
              <Alert kind="success" title="Signed">
                {current.signer_name}
                {current.signer_title ? `, ${current.signer_title}` : ""} signed version{" "}
                {current.baa_version} on {dateTime(current.signed_at)}.
              </Alert>
              {redirectIn !== null && (
                <div
                  className="mt-3 flex flex-wrap items-center gap-3"
                  role="status"
                  aria-live="polite"
                >
                  <p className="text-sm text-slate-700">
                    Taking you to the next step in {Math.max(redirectIn, 0)} second
                    {redirectIn === 1 ? "" : "s"}…
                  </p>
                  <Button variant="secondary" onClick={() => setRedirectIn(0)}>
                    Continue now
                  </Button>
                </div>
              )}
              <div className="mt-4">
                <BaaDocument />
              </div>
              {embedded && canDownload && (
                <Button variant="secondary" loading={downloading} onClick={download}>
                  <Download className="h-4 w-4" />
                  Download signed BAA (PDF)
                </Button>
              )}
            </Card>
          ) : ctx?.role !== "practice_owner" ? (
            <Alert kind="info">
              The practice owner needs to sign the BAA before files can be uploaded.
            </Alert>
          ) : (
            <Card>
              <div
                data-tour="baa-text"
                className="h-80 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-4"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 20) setRead(true);
                }}
              >
                <BaaDocument />
              </div>
              {!read && (
                <p className="mt-2 text-xs text-slate-500">
                  Scroll to the end of the agreement to sign.
                </p>
              )}
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Your full name" required>
                  <Input value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field label="Title" required>
                  <Input
                    value={title}
                    placeholder="Practice manager, owner physician..."
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </Field>
              </div>
              <div
                className="mt-4 rounded-md border border-slate-200 p-4"
                aria-live="polite"
                data-tour="baa-preview"
              >
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Signature preview
                </div>
                <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-600">Signer</dt>
                    <dd className="font-semibold text-slate-900">
                      {name.trim() || "Not entered yet"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Title</dt>
                    <dd className="font-semibold text-slate-900">
                      {title.trim() || "Not entered yet"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Agreement version</dt>
                    <dd className="font-semibold text-slate-900">{BAA_VERSION}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Signing time</dt>
                    <dd className="font-semibold text-slate-900">{dateTime(now.toISOString())}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-slate-600">Status</dt>
                    <dd className="font-semibold text-slate-900">
                      {!read
                        ? "Read the agreement to the end"
                        : !name.trim() || !title.trim()
                          ? "Enter your name and title"
                          : !agree
                            ? "Tick the agreement box"
                            : "Ready to sign"}
                    </dd>
                  </div>
                </dl>
              </div>
              <div className="mt-4" data-tour="baa-agree">
                <Checkbox
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                  label="I have authority to sign for the practice and I agree to this Business Associate Agreement. Typing my name is my electronic signature."
                />
              </div>
              {err && (
                <div className="mt-3">
                  <Alert kind="error">{err}</Alert>
                </div>
              )}
              <Button
                className="mt-4"
                loading={busy}
                disabled={!agree || !read || !name.trim() || !title.trim()}
                hint={
                  !read
                    ? "Read the agreement to the end"
                    : !name.trim()
                      ? "Enter your full name"
                      : !title.trim()
                        ? "Enter your job title"
                        : "Tick the box to agree"
                }
                onClick={sign}
              >
                Sign agreement
              </Button>
            </Card>
          )
        }
      </Loadable>
    </div>
  );
}

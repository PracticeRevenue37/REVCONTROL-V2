import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { friendlyDbError } from "@/lib/onboarding";
import { ErrorMsg, Field, ReadOnlyNote, btn, inputCls } from "./ui";

const BAA_VERSION = "v1-draft";

const PARAGRAPHS = [
  "This Business Associate Agreement (\"Agreement\") is entered into between the Covered Entity (the \"Practice\") and RCM Audit Platform (the \"Business Associate\").",
  "1. Definitions. Terms used but not otherwise defined in this Agreement have the same meaning as those terms in the HIPAA Rules, 45 CFR Parts 160 and 164.",
  "2. Obligations of Business Associate. Business Associate agrees not to use or disclose Protected Health Information (PHI) other than as permitted or required by this Agreement or as required by law.",
  "3. Safeguards. Business Associate will use appropriate administrative, physical, and technical safeguards, and comply with Subpart C of 45 CFR Part 164 with respect to electronic PHI, to prevent use or disclosure other than as provided by this Agreement.",
  "4. Reporting. Business Associate will report to the Practice any use or disclosure of PHI not provided for by this Agreement, including breaches of unsecured PHI as required by 45 CFR 164.410, and any security incident of which it becomes aware.",
  "5. Subcontractors. Business Associate will ensure that any subcontractors that create, receive, maintain, or transmit PHI on its behalf agree to the same restrictions and conditions.",
  "6. Access and Amendment. Business Associate will make PHI available to the Practice as necessary to satisfy the Practice's obligations under 45 CFR 164.524 and 164.526.",
  "7. Permitted Uses. Business Associate may use or disclose PHI solely to perform billing and revenue cycle audit services for the Practice.",
  "8. Term and Termination. This Agreement remains in effect until terminated. Upon termination, Business Associate will return or destroy all PHI received from the Practice, where feasible.",
  "9. Miscellaneous. This Agreement shall be interpreted to permit compliance with the HIPAA Rules. [Placeholder text — final terms to be provided by legal counsel.]",
];

type Signed = { signer_name: string; signed_at: string | null };

export function BaaPanel({ canEdit, onSigned }: { canEdit: boolean; onSigned?: () => void }) {
  const [loading, setLoading] = useState(true);
  const [signed, setSigned] = useState<Signed | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc("has_signed_baa");
      if (error) setError(friendlyDbError(error));
      else if (data) {
        // Try to read signature details; fall back gracefully if not readable.
        const { data: row } = await supabase
          .from("baa_signatures")
          .select("signer_name, signed_at")
          .order("signed_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        setSigned({ signer_name: (row?.signer_name as string) ?? "", signed_at: (row?.signed_at as string) ?? null });
      }
      setLoading(false);
    })();
  }, []);

  function onScroll() {
    const el = boxRef.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 8) setScrolled(true);
  }

  async function sign() {
    setError(null);
    setBusy(true);
    const { error } = await supabase.rpc("sign_baa", {
      p_signer_name: name.trim(),
      p_signer_title: title.trim(),
      p_baa_version: BAA_VERSION,
    });
    setBusy(false);
    if (error) return setError(friendlyDbError(error));
    setSigned({ signer_name: name.trim(), signed_at: new Date().toISOString() });
    onSigned?.();
  }

  if (loading) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-5">
      <span className="inline-block rounded-md border border-yellow-400 bg-yellow-100 px-3 py-1.5 text-sm font-semibold text-yellow-900">
        DRAFT – to be finalized by legal counsel
      </span>
      <div
        ref={boxRef}
        onScroll={onScroll}
        tabIndex={0}
        className="h-72 space-y-3 overflow-y-auto rounded-md border border-border bg-muted/40 p-5 text-base leading-relaxed"
      >
        <h3 className="text-lg font-semibold">Business Associate Agreement ({BAA_VERSION})</h3>
        {PARAGRAPHS.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>

      <ErrorMsg msg={error} />

      {signed ? (
        <div className="rounded-md border border-primary/30 bg-primary/5 px-5 py-4 text-base">
          <p className="font-semibold">
            Signed on {signed.signed_at ? new Date(signed.signed_at).toLocaleDateString() : "file"}
          </p>
          {signed.signer_name && <p className="text-muted-foreground">Signed by {signed.signer_name}</p>}
        </div>
      ) : !canEdit ? (
        <ReadOnlyNote show />
      ) : (
        <div className="space-y-4">
          {!scrolled && <p className="text-sm text-muted-foreground">Please scroll to the end of the agreement to continue.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name">
              <input className={inputCls} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Title">
              <input className={inputCls} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Practice Owner" />
            </Field>
          </div>
          <label className="flex items-start gap-3 text-base">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            I have read and agree to the Business Associate Agreement
          </label>
          <button className={btn} disabled={!scrolled || !name.trim() || !agree || busy} onClick={sign}>
            {busy ? "Signing…" : "Sign"}
          </button>
        </div>
      )}
    </div>
  );
}

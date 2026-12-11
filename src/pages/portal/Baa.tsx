import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "@/lib/router-compat";
import { Download } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { downloadProtected, errorText, invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { BAA_VERSION } from "@/lib/constants";
import { formatBaaDateTime, formatBaaSigningDate } from "@/lib/format";
import { baaText } from "@/data/baa";
import {
  baaSimpleFirstMissingTarget,
  baaSimpleMissingMessage,
  formatLocationAddress,
  reflowBaaSection,
  validBaaRoster,
  type BaaRosterName,
} from "@/lib/baa-signature";
import { baaRosterPrefill } from "@/lib/npi-registry";
import { currentBaa } from "@/lib/baa-current";
import { PracticeProfileForm } from "@/components/practice/PracticeProfileForm";
import { Brand } from "@/components/layout/Brand";
import { Alert, Button, Card, Checkbox, Field, Input, Loadable, PageHeader } from "@/components/ui";

type Signed = {
  id: string;
  baa_version: string;
  signer_name: string;
  signer_title: string | null;
  signed_at: string;
  signed_ip: string | null;
};

type BaaDetailsResponse = {
  entity: string | null;
  address: string | null;
  npi_tin: string | null;
  signature: string | null;
  email: string | null;
  signed_ip: string | null;
};

export type BaaSignedValues = {
  entity?: string | null;
  address?: string | null;
  signature?: string | null;
  signerName?: string | null;
  signerTitle?: string | null;
  signerEmail?: string | null;
  signedAt?: string | null;
  npiTin?: string | null;
  ip?: string | null;
  timezone?: string | null;
};

export function BaaDocument({
  version = BAA_VERSION,
  signedValues,
  timeZone,
}: {
  version?: string;
  signedValues?: BaaSignedValues | null;
  timeZone?: string | null;
}) {
  const doc = baaText(version);
  const fill: Record<string, string> | null = signedValues
    ? {
        "{{client_entity_name}}": signedValues.entity?.trim() || "—",
        "{{client_address}}": signedValues.address?.trim() || "—",
        "{{client_signature}}":
          signedValues.signature?.trim() ||
          (signedValues.signerName?.trim() ? `/s/ ${signedValues.signerName.trim()}` : "—"),
        "{{signer_name}}": signedValues.signerName?.trim() || "—",
        "{{signer_title}}": signedValues.signerTitle?.trim() || "—",
        "{{signer_email}}": signedValues.signerEmail?.trim() || "—",
        "{{acceptance_datetime}}": signedValues.signedAt
          ? formatBaaDateTime(signedValues.signedAt, signedValues.timezone)
          : "—",
        "{{client_npi_tin}}": signedValues.npiTin?.trim() || "—",
        "{{acceptance_ip}}": signedValues.ip?.trim() || "—",
      }
    : null;
  return (
    <div className="baa-document space-y-4 leading-relaxed">
      <h2 className="text-lg">{doc.title}</h2>
      <p>{formatBaaSigningDate(signedValues?.signedAt, signedValues?.timezone ?? timeZone)}</p>
      <p className="text-xs text-slate-500">Version {version}</p>
      {doc.sections.map(([h, t]) => (
        <div key={h}>
          <div className="baa-section-heading font-semibold">{h}</div>
          <div className="space-y-2">
            {reflowBaaSection(t).map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>
        </div>
      ))}
      {doc.signatureRows && (
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr>
              <th className="border border-slate-200 p-2" scope="col">
                <span className="sr-only">Field</span>
              </th>
              <th className="border border-slate-200 p-2" scope="col">
                Business Associate
              </th>
              <th className="border border-slate-200 p-2" scope="col">
                Covered Entity
              </th>
            </tr>
          </thead>
          <tbody>
            {doc.signatureRows.map(([label, ba, ce]) => (
              <tr key={label}>
                <th className="border border-slate-200 p-2" scope="row">
                  {label}
                </th>
                <td className="border border-slate-200 p-2">{ba}</td>
                <td className="border border-slate-200 p-2">
                  {fill ? (fill[ce] ?? ce) : "Filled in when you sign"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Scrollable BAA, name and title, checkbox, Sign. Uploads stay disabled until signed (PRD 12.2). */
export default function Baa({
  embedded,
  onSigned,
  redirectLabel,
}: {
  embedded?: boolean;
  onSigned?: () => void;
  redirectLabel?: string;
}) {
  const { ctx } = useAuth();
  const nav = useNavigate();
  const signed = useAsync(async () => {
    if (!ctx?.org_id) return { agreements: [] as Signed[], accepted: false };
    const { data, error } = await supabase
      .from("baa_agreements")
      .select("id,baa_version,signer_name,signer_title,signed_at,signed_ip")
      .eq("org_id", ctx.org_id)
      .order("signed_at");
    if (error) throw error;
    const accepted = await rpc<boolean>("has_signed_baa");
    return { agreements: data as Signed[], accepted };
  }, [ctx?.org_id]);
  const reloadSigned = signed.reload;
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void reloadSigned(true);
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reloadSigned]);
  const org = useAsync(async () => {
    if (!ctx?.org_id) return null;
    const [orgRes, locRes] = await Promise.all([
      supabase
        .from("organizations")
        .select("name,group_npi,timezone")
        .eq("id", ctx.org_id)
        .maybeSingle(),
      supabase
        .from("locations")
        .select("address1,city,state,zip")
        .eq("org_id", ctx.org_id)
        .order("name"),
    ]);
    const orgRow = orgRes.data as {
      name: string | null;
      group_npi: string | null;
      timezone: string | null;
    } | null;
    const primaryAddress =
      ((locRes.data ?? []) as {
        address1: string | null;
        city: string | null;
        state: string | null;
        zip: string | null;
      }[])
        .map(formatLocationAddress)
        .find(Boolean) ?? "";
    return orgRow ? { ...orgRow, primaryAddress } : null;
  }, [ctx?.org_id]);
  const changes = useAsync(() => ctx?.org_id ? rpc<boolean>("changes_0186_enabled", { p_org: ctx.org_id }) : Promise.resolve(false), [ctx?.org_id]);
  const [providerName, setProviderName] = useState<BaaRosterName>({ first_name: "", last_name: "" });
  const [staffNames, setStaffNames] = useState<BaaRosterName[]>([]);
  const [noStaff, setNoStaff] = useState(false);
  // Pre-fill signer names from the providers and staff already entered; all stay editable and required as before.
  const entered = useAsync(async () => {
    if (!ctx?.org_id || changes.data !== true) return null;
    const [p, s] = await Promise.all([
      supabase
        .from("providers")
        .select("full_name,active,is_billing")
        .eq("org_id", ctx.org_id)
        .order("full_name"),
      supabase
        .from("staff_roster")
        .select("first_name,last_name")
        .eq("org_id", ctx.org_id)
        .order("last_name"),
    ]);
    return baaRosterPrefill(
      (p.data ?? []) as { full_name: string | null; active: boolean | null; is_billing: boolean | null }[],
      (s.data ?? []) as { first_name: string | null; last_name: string | null }[],
    );
  }, [ctx?.org_id, changes.data]);
  useEffect(() => {
    if (!entered.data) return;
    const { provider, staff } = entered.data;
    if (provider) setProviderName((cur) => (cur.first_name || cur.last_name ? cur : provider));
    if (staff.length) setStaffNames((cur) => (cur.length ? cur : staff));
  }, [entered.data]);
  const roster = { provider: providerName, staff: staffNames };
  const rosterError = changes.data === true && (!validBaaRoster(roster) || (!staffNames.length && !noStaff)) ? "Enter the provider and every staff signer’s first and last name, or confirm there are no staff." : null;
  const [email, setEmail] = useState("");
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
  }, []);
  const entity = org.data?.name?.trim() ?? "";
  const address = org.data?.primaryAddress?.trim() ?? "";
  const npiTin = org.data?.group_npi?.trim() ?? "";
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const name = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
  const signature = name ? `/s/ ${name}` : "";
  const title = "Authorized representative";
  const [agree, setAgree] = useState(false);
  const [read, setRead] = useState(false);
  const agreementBoxRef = useRef<HTMLDivElement>(null);
  const checkScrolledToEnd = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    if (Math.ceil(el.scrollTop + el.clientHeight) >= el.scrollHeight - 24) setRead(true);
  }, []);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [redirectIn, setRedirectIn] = useState<number | null>(null);
  const [justSigned, setJustSigned] = useState<BaaDetailsResponse | null>(null);
  const onSignedRef = useRef(onSigned);
  onSignedRef.current = onSigned;
  const proceed = useCallback(() => {
    setRedirectIn(null);
    if (onSignedRef.current) onSignedRef.current();
    else nav("/app");
  }, [nav]);
  useEffect(() => {
    if (redirectIn === null) return;
    if (redirectIn <= 0) {
      proceed();
      return;
    }
    const t = setTimeout(() => setRedirectIn((prev) => (prev === null ? null : prev - 1)), 1000);
    return () => clearTimeout(t);
  }, [redirectIn, proceed]);
  const sign = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (changes.loading || changes.error) throw new Error("Signing availability could not be verified. Please reload.");
      if (rosterError) throw new Error(rosterError);
      const res = await invoke<{ agreement_id: string }>("baa-download", {
        action: "accept",
        entity,
        address,
        npi_tin: npiTin,
        signer_name: name,
        signer_title: title,
        signature,
        agree,
        ...(changes.data === true ? { signing_roster: roster, no_staff: noStaff } : {}),
      });
      const agreementId = res?.agreement_id;
      setJustSigned({
        entity: entity.trim(),
        address: address.trim(),
        npi_tin: npiTin.replace(/[\s-]/g, ""),
        signature: `/s/ ${name.trim()}`,
        email: email.trim() || null,
        signed_ip: null,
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
  const agreements = signed.data?.agreements ?? [];
  const current = signed.data?.accepted ? currentBaa(agreements) : undefined;
  const history = agreements.filter((s) => s.baa_version !== BAA_VERSION);
  useEffect(() => {
    if (!current) checkScrolledToEnd(agreementBoxRef.current);
  }, [current, checkScrolledToEnd]);
  const canDownload = ctx?.role === "practice_owner" || ctx?.role === "admin";
  const signedDetails = useAsync(async () => {
    if (!current?.id || !canDownload) return null;
    return invoke<BaaDetailsResponse>("baa-download", {
      action: "details",
      agreement_id: current.id,
    }).catch(() => null);
  }, [current?.id, canDownload]);
  const formState = {
    read,
    entity,
    address,
    npiTin,
    firstName,
    lastName,
    agree,
  };
  const missing = baaSimpleMissingMessage(formState) ?? rosterError ?? (changes.loading || changes.error ? "Checking signing availability." : null);
  const missingTarget = baaSimpleFirstMissingTarget(formState);
  const normalizedSignature = firstName.trim() && lastName.trim() ? `/s/ ${name}` : null;
  const displayZone = org.data?.timezone || "UTC";
  const currentSignedValues: BaaSignedValues | null = current
    ? {
        entity: signedDetails.data?.entity ?? justSigned?.entity ?? org.data?.name ?? null,
        address:
          signedDetails.data?.address ?? justSigned?.address ?? org.data?.primaryAddress ?? null,
        signature:
          signedDetails.data?.signature ?? justSigned?.signature ?? `/s/ ${current.signer_name}`,
        signerName: current.signer_name,
        signerTitle: current.signer_title,
        signerEmail: signedDetails.data?.email ?? justSigned?.email ?? (email || null),
        signedAt: current.signed_at,
        npiTin: signedDetails.data?.npi_tin ?? justSigned?.npi_tin ?? org.data?.group_npi ?? null,
        ip: signedDetails.data?.signed_ip ?? current.signed_ip ?? justSigned?.signed_ip ?? null,
        timezone: displayZone,
      }
    : null;
  const countdownLabel =
    redirectLabel ?? (onSigned ? "Taking you to the next step" : "Taking you to your dashboard");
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
    <div className="baa-signing">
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
      {ctx?.role === "practice_owner" && <section className="mb-4" aria-label="Practice patient volume"><h2 className="mb-3 text-lg">Practice patient volume</h2><PracticeProfileForm volumeOnly /></section>}
      <div className="baa-email-frame">
        <header className="baa-email-header">
          <Brand />
          <p>by UControl Billing · Revenue Cycle Management</p>
        </header>
        <Loadable state={signed}>
          {() =>
            current ? (
              <Card className="baa-email-card">
                <Alert kind="success" title={`Signed version ${current.baa_version}`}>
                  {current.signer_name}
                  {current.signer_title ? `, ${current.signer_title}` : ""} signed on{" "}
                  {formatBaaDateTime(current.signed_at, displayZone)}.
                </Alert>
                {redirectIn !== null && (
                  <div
                    className="mt-3 flex flex-wrap items-center gap-3"
                    role="status"
                    aria-live="polite"
                  >
                    <p className="text-sm text-slate-700">
                      {countdownLabel} in {Math.max(redirectIn, 0)} second
                      {redirectIn === 1 ? "" : "s"}…
                    </p>
                    <Button variant="secondary" onClick={proceed}>
                      Continue now
                    </Button>
                  </div>
                )}
                <div className="mt-4">
                  <BaaDocument signedValues={currentSignedValues} />
                </div>
                {embedded && canDownload && (
                  <Button className="mt-4" variant="secondary" loading={downloading} onClick={download}>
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
              <>
                {history.length > 0 && (
                  <Alert kind="warning" title={`Please sign BAA version ${BAA_VERSION}`}>
                    Your previous agreement is kept as history. Your profile, locations and providers are unchanged.
                  </Alert>
                )}
                <Card className="baa-email-card">
                <div
                  id="baa-agreement-scroll"
                  ref={agreementBoxRef}
                  data-tour="baa-text"
                  className="baa-agreement-scroll overflow-y-auto"
                  role="region"
                  aria-label="Business associate agreement"
                  tabIndex={0}
                  onScroll={(e) => checkScrolledToEnd(e.currentTarget)}
                >
                  <BaaDocument timeZone={displayZone} />
                </div>
                <p
                  className={`baa-scroll-status mt-2 text-sm font-medium ${read ? "is-read" : ""}`}
                  role="status"
                >
                  {read
                    ? "Reached the end of the agreement."
                    : "Scroll inside the agreement box above to the bottom to unlock I Agree."}
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Practice legal name"
                    hint="Pre-filled from your practice profile."
                  >
                    <Input id="baa-entity" value={entity} readOnly aria-readonly="true" />
                  </Field>
                  <Field label="NPI or Tax ID" hint="Pre-filled from your practice profile.">
                    <Input
                      id="baa-npi-tin"
                      value={npiTin}
                      readOnly
                      aria-readonly="true"
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Practice address" hint="Pre-filled from your primary location.">
                      <Input id="baa-address" value={address} readOnly aria-readonly="true" />
                    </Field>
                  </div>
                  <Field label="First name" required>
                    <Input
                      id="baa-first-name"
                      autoComplete="given-name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                  </Field>
                  <Field label="Last name" required>
                    <Input
                      id="baa-last-name"
                      autoComplete="family-name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                  </Field>
                  <Field label="Account email">
                    <Input value={email} readOnly aria-readonly="true" />
                  </Field>
                </div>
                {changes.data === true && <section className="mt-4 space-y-3" aria-label="Provider and staff signers">
                  <h2 className="text-lg">Provider and staff signers</h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Provider first name" required><Input maxLength={100} value={providerName.first_name} onChange={e => setProviderName({ ...providerName, first_name: e.target.value })} /></Field>
                    <Field label="Provider last name" required><Input maxLength={100} value={providerName.last_name} onChange={e => setProviderName({ ...providerName, last_name: e.target.value })} /></Field>
                  </div>
                  <Checkbox label="This practice has no staff signers" checked={noStaff} onChange={e => { setNoStaff(e.target.checked); if (e.target.checked) setStaffNames([]); }} />
                  {staffNames.map((person, i) => <div key={i} className="grid gap-3 sm:grid-cols-2">
                    <Field label={`Staff ${i + 1} first name`} required><Input maxLength={100} value={person.first_name} onChange={e => setStaffNames(staffNames.map((n, j) => j === i ? { ...n, first_name: e.target.value } : n))} /></Field>
                    <Field label={`Staff ${i + 1} last name`} required><Input maxLength={100} value={person.last_name} onChange={e => setStaffNames(staffNames.map((n, j) => j === i ? { ...n, last_name: e.target.value } : n))} /></Field>
                    <Button variant="ghost" onClick={() => setStaffNames(staffNames.filter((_, j) => j !== i))}>Remove staff {i + 1}</Button>
                  </div>)}
                  <Button variant="secondary" disabled={noStaff || staffNames.length >= 200} onClick={() => setStaffNames([...staffNames, { first_name: "", last_name: "" }])}>Add staff signer</Button>
                </section>}
                <div
                  className="baa-signature-preview mt-4 p-4"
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
                      <dt className="text-slate-600">Agreement version</dt>
                      <dd className="font-semibold text-slate-900">{BAA_VERSION}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-600">Signing time</dt>
                      <dd className="font-semibold text-slate-900">
                        Recorded by server in UTC when you sign
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-slate-600">Status</dt>
                      <dd className="font-semibold text-slate-900">
                        {missing ?? `Ready to sign (${normalizedSignature})`}
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className="mt-4" data-tour="baa-agree">
                  <Checkbox
                    id="baa-agree-checkbox"
                    checked={agree}
                    onChange={(e) => setAgree(e.target.checked)}
                    label="I have read and agree to this Business Associate Agreement and I am authorized to sign for this practice"
                  />
                </div>
                {err && (
                  <div className="mt-3">
                    <Alert kind="error">{err}</Alert>
                  </div>
                )}
                <Button
                  className="baa-agree-button mt-4"
                  loading={busy}
                  disabled={!!missing}
                  hint={missing ?? undefined}
                  hintFor={missingTarget}
                  onClick={sign}
                >
                  I Agree
                </Button>
                </Card>
              </>
            )
          }
        </Loadable>
        {history.length > 0 && (
          <details className="baa-email-card p-4">
            <summary className="cursor-pointer font-semibold">Previous agreements</summary>
            {history.map((agreement) => (
              <p key={agreement.id} className="mt-2 text-sm">
                Version {agreement.baa_version} signed by {agreement.signer_name} on{" "}
                {formatBaaDateTime(agreement.signed_at, displayZone)}. Historical acceptance only.
              </p>
            ))}
          </details>
        )}
        <footer className="baa-email-footer">
          REVCONTROL by UControl Billing · Revenue Cycle Management ·{" "}
          <a href="mailto:info@revcontrolai.com">info@revcontrolai.com</a> ·{" "}
          <a href="https://ucontrolbilling.com">ucontrolbilling.com</a>
        </footer>
      </div>
    </div>
  );
}

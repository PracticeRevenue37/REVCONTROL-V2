import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { downloadIdentityValid, mailingAddressValid, practiceLogoValid, practicePhoneValid, type Correspondence } from "@/lib/appeals/correspondence";
import { appealPayerLabel } from "@/lib/appeals/export";
import { loadPayerAddresses, savePayerAddresses, locationMailingAddress, type MailingLocation } from "@/lib/appeals/contact-preferences";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { invoke } from "@/lib/api";
import { useAsync } from "@/lib/hooks";

export function CorrespondenceModal({
  orgId,
  letters,
  onClose,
  onDownload,
}: {
  orgId: string;
  letters: { id: string; payer: string }[];
  onClose: () => void;
  onDownload: (details: Record<string, Correspondence>) => void;
}) {
  const { ctx, session } = useAuth();
  const ids = letters.map((l) => l.id).join(",");
  const readiness = useAsync(async () => {
    const results = await Promise.all(ids.split(",").filter(Boolean).map((id) => invoke<{ warnings: string[] }>("appeals", { action: "readiness", appeal_id: id })));
    return [...new Set(results.flatMap((r) => r.warnings))];
  }, [ids]);
  const [identity, setIdentity] = useState<Record<string, { member_id: string; patient_dob: string; signer_npi: string }>>({});
  const [locations, setLocations] = useState<MailingLocation[]>([]);
  const [phoneConfirmed, setPhoneConfirmed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const touched = useRef({ address: false, phone: false, payers: false });
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [logo, setLogo] = useState<string>();
  const [credentials, setCredentials] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [payers, setPayers] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!orgId || !ctx?.user_id) return;
    let active = true;
    try {
      const saved = loadPayerAddresses(window.localStorage, ctx.user_id, orgId);
      if (!touched.current.payers) setPayers(saved);
    } catch { /* Browser storage is optional. */ }
    Promise.all([
      supabase.from("locations").select("id,name,address1,city,state,zip").eq("org_id", orgId).order("name"),
      supabase.from("profiles").select("phone").eq("id", ctx.user_id).maybeSingle(),
    ]).then(([places, profile]) => {
      if (!active) return;
      if (places.error || profile.error) setNotice("Some contact suggestions could not be loaded. Enter and confirm the details below.");
      const list = (places.data ?? []) as MailingLocation[];
      setLocations(list);
      if (list.length === 1 && list[0] && !touched.current.address) setAddress(locationMailingAddress(list[0]));
      const suggested = profile.data?.phone ?? session?.user.user_metadata?.phone;
      if (typeof suggested === "string" && !touched.current.phone) setPhone(suggested);
    }).catch(() => { if (active) setNotice("Contact suggestions could not be loaded. Enter the details below."); });
    return () => { active = false; };
  }, [orgId, ctx?.user_id, session?.user.id]);
  const names = [...new Set(letters.map((l) => l.payer))];
  const details = Object.fromEntries(
    letters.map((l) => [
      l.id,
      {
        practice_address: address,
        practice_phone: phone,
        letter_date: date,
        payer_address: payers[l.payer] ?? "",
        payer: l.payer,
        signer_credentials: credentials,
        ...(identity[l.id] ?? { member_id: "", patient_dob: "", signer_npi: "" }),
        ...(logo ? { practice_logo: logo } : {}),
      },
    ]),
  );
  const valid = !readiness.loading && !readiness.error && phoneConfirmed && letters.length > 0 && Object.values(details).every(downloadIdentityValid);
  return (
    <Modal
      open
      title="Letter correspondence"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            hint={!valid ? "Complete Member ID, patient date of birth, individual NPI, addresses, phone and letter date" : undefined}
            onClick={() => {
              if (!valid) return;
              if (orgId && ctx?.user_id) {
                let saved = false;
                try { saved = savePayerAddresses(window.localStorage, ctx.user_id, orgId, payers); } catch { /* Download still works. */ }
                if (!saved) {
                  setNotice("Payer addresses could not be remembered in this browser. Download again to continue without saving.");
                  if (notice !== "Payer addresses could not be remembered in this browser. Download again to continue without saving.") return;
                }
              }
              onDownload(details);
            }}
          >
            Download {letters.length > 1 ? "ZIP" : "PDF"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {readiness.error && <p role="alert" className="text-sm ui-warning">Claim details could not be checked. Close and try again before downloading.</p>}
        {!!readiness.data?.length && <div role="alert" className="text-sm ui-warning">
          {readiness.data.map((warning) => <p key={warning}>{warning}</p>)}
        </div>}
        {!Object.values(details).every(downloadIdentityValid) && <p role="alert" className="text-sm ui-warning">Download is blocked until every letter has a Member ID, a valid patient date of birth and the signing provider’s valid individual NPI, plus complete correspondence details.</p>}
        {notice && <p role="status" className="text-sm">{notice}</p>}
        {(!mailingAddressValid(address) || names.some((name) => !mailingAddressValid(payers[name]))) && <p role="alert" className="text-sm ui-warning">Enter complete practice and payer mailing addresses: street or PO Box, city, two-letter state and ZIP code. Missing or invalid addresses cannot be printed.</p>}
        <Field label="Practice logo (optional)" hint="PNG or JPEG, up to 1 MB. Used for this download only.">
          <Input type="file" accept="image/png,image/jpeg" onChange={async (e) => {
            const file = e.target.files?.[0];
            setLogo(undefined);
            if (!file) return;
            if (file.size > 1024 * 1024 || !["image/png", "image/jpeg"].includes(file.type)) { setNotice("Choose a PNG or JPEG practice logo up to 1 MB."); return; }
            try {
              const result = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(); reader.onerror = reject; reader.readAsDataURL(file); });
              if (!practiceLogoValid(result)) { setNotice("This practice logo cannot be printed."); return; }
              setLogo(result);
            } catch { setNotice("The practice logo could not be read. Choose it again."); }
          }} />
        </Field>
        <Field label="Signer credentials (optional)"><Input maxLength={80} value={credentials} onChange={(e) => setCredentials(e.target.value)} /></Field>
        {letters.map((letter, n) => {
          const values = identity[letter.id] ?? { member_id: "", patient_dob: "", signer_npi: "" };
          const update = (key: keyof typeof values, value: string) => setIdentity({ ...identity, [letter.id]: { ...values, [key]: value } });
          return <fieldset key={letter.id} className="space-y-3">
            {letters.length > 1 && <legend className="text-sm font-semibold break-normal">Letter {n + 1} — {appealPayerLabel(letter.payer)}</legend>}
            <Field label="Member ID" hint="Used for this download only; never saved."><Input autoComplete="off" maxLength={100} value={values.member_id} onChange={(e) => update("member_id", e.target.value)} /></Field>
            <Field label="Patient date of birth" hint="Used for this download only; never saved."><Input autoComplete="off" type="date" max={new Date().toISOString().slice(0, 10)} value={values.patient_dob} onChange={(e) => update("patient_dob", e.target.value)} /></Field>
            <Field label="Signing provider’s individual NPI" hint="Individual NPI only, not the group NPI. Never saved."><Input autoComplete="off" inputMode="numeric" maxLength={10} value={values.signer_npi} onChange={(e) => update("signer_npi", e.target.value)} /></Field>
          </fieldset>;
        })}
        {locations.length > 1 && <Field label="Practice location">
          <Select defaultValue="" placeholder="Choose a mailing location" options={locations.map((l) => [l.id, l.name || l.address1 || "Practice location"] as [string, string])} onChange={(e) => {
            const place = locations.find((l) => l.id === e.target.value);
            if (place) { touched.current.address = true; setAddress(locationMailingAddress(place)); }
          }} />
        </Field>}
        <Field label="Practice mailing address" required>
          <Textarea
            rows={3}
            maxLength={600}
            value={address}
            onChange={(e) => { touched.current.address = true; setAddress(e.target.value); }}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Practice phone" required hint="10-digit US number, optionally prefixed with +1.">
            <Input
              type="tel"
              aria-invalid={phone.length > 0 && !practicePhoneValid(phone)}
              aria-describedby={phone.length > 0 && !practicePhoneValid(phone) ? "appeal-phone-error" : undefined}
              maxLength={40}
              value={phone}
              onChange={(e) => { touched.current.phone = true; setPhone(e.target.value); setPhoneConfirmed(false); }}
            />
            {phone.length > 0 && !practicePhoneValid(phone) && <p id="appeal-phone-error" role="alert" className="text-sm ui-warning">Enter a valid 10-digit US phone number, optionally with +1.</p>}
          </Field>
          <Field label="Letter date" required hint="Confirm this date before downloading.">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Checkbox label="This is the practice phone number." checked={phoneConfirmed} onChange={(e) => setPhoneConfirmed(e.target.checked)} />
        {names.map((name) => (
          <Field key={name} label={`${appealPayerLabel(name)} mailing address`} required>
            <Textarea
              rows={3}
              maxLength={600}
              value={payers[name] ?? ""}
              onChange={(e) => { touched.current.payers = true; setPayers({ ...payers, [name]: e.target.value }); }}
            />
          </Field>
        ))}
        <p className="text-sm text-muted-foreground">
          Confirm the sender and each payer’s address. Payer addresses are remembered for this practice and account in this browser only.
        </p>
      </div>
    </Modal>
  );
}

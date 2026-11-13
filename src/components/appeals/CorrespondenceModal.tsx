import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { correspondenceValid, type Correspondence } from "@/lib/appeals/correspondence";
import { loadPayerAddresses, savePayerAddresses, locationMailingAddress, type MailingLocation } from "@/lib/appeals/contact-preferences";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export function CorrespondenceModal({
  letters,
  onClose,
  onDownload,
}: {
  letters: { id: string; payer: string }[];
  onClose: () => void;
  onDownload: (details: Record<string, Correspondence>) => void;
}) {
  const { ctx, session } = useAuth();
  const [locations, setLocations] = useState<MailingLocation[]>([]);
  const [phoneConfirmed, setPhoneConfirmed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const touched = useRef({ address: false, phone: false, payers: false });
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [payers, setPayers] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!ctx?.org_id || !ctx.user_id) return;
    let active = true;
    try {
      const saved = loadPayerAddresses(window.localStorage, ctx.user_id, ctx.org_id);
      if (!touched.current.payers) setPayers(saved);
    } catch { /* Browser storage is optional. */ }
    Promise.all([
      supabase.from("locations").select("id,name,address1,city,state,zip").eq("org_id", ctx.org_id).order("name"),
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
  }, [ctx?.org_id, ctx?.user_id, session?.user.id]);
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
      },
    ]),
  );
  const valid = phoneConfirmed && letters.length > 0 && Object.values(details).every(correspondenceValid);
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
            hint={!valid ? "Complete the addresses, phone and letter date" : undefined}
            onClick={() => {
              if (!valid) return;
              if (ctx?.org_id && ctx.user_id) {
                let saved = false;
                try { saved = savePayerAddresses(window.localStorage, ctx.user_id, ctx.org_id, payers); } catch { /* Download still works. */ }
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
        {notice && <p role="status" className="text-sm">{notice}</p>}
        {locations.length > 1 && <Field label="Practice location">
          <Select defaultValue="" onChange={(e) => {
            const place = locations.find((l) => l.id === e.target.value);
            if (place) { touched.current.address = true; setAddress(locationMailingAddress(place)); }
          }}>
            <option value="">Choose a mailing location</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name || l.address1 || "Practice location"}</option>)}
          </Select>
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
          <Field label="Practice phone" required>
            <Input
              type="tel"
              maxLength={40}
              value={phone}
              onChange={(e) => { touched.current.phone = true; setPhone(e.target.value); setPhoneConfirmed(false); }}
            />
          </Field>
          <Field label="Letter date" required hint="Confirm this date before downloading.">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={phoneConfirmed} onChange={(e) => setPhoneConfirmed(e.target.checked)} />This is the practice phone number.</label>
        {names.map((name) => (
          <Field key={name} label={`${name} mailing address`} required>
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

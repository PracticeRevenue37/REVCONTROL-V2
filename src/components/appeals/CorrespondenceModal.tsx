import { useState } from "react";
import { Button, Field, Input, Modal, Textarea } from "@/components/ui";
import { correspondenceValid, type Correspondence } from "@/lib/appeals/correspondence";

export function CorrespondenceModal({
  letters,
  onClose,
  onDownload,
}: {
  letters: { id: string; payer: string }[];
  onClose: () => void;
  onDownload: (details: Record<string, Correspondence>) => void;
}) {
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [payers, setPayers] = useState<Record<string, string>>({});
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
  const valid = letters.length > 0 && Object.values(details).every(correspondenceValid);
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
              if (valid) onDownload(details);
            }}
          >
            Download {letters.length > 1 ? "ZIP" : "PDF"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Practice mailing address" required>
          <Textarea
            rows={3}
            maxLength={600}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Practice phone" required>
            <Input
              type="tel"
              maxLength={40}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>
          <Field label="Letter date" required hint="Confirm this date before downloading.">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {names.map((name) => (
          <Field key={name} label={`${name} mailing address`} required>
            <Textarea
              rows={3}
              maxLength={600}
              value={payers[name] ?? ""}
              onChange={(e) => setPayers({ ...payers, [name]: e.target.value })}
            />
          </Field>
        ))}
        <p className="text-sm text-muted-foreground">
          Confirm the sender and each payer’s address. These details are not saved for future
          downloads.
        </p>
      </div>
    </Modal>
  );
}

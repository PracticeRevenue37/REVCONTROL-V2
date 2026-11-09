import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { invoke, errorText } from "@/lib/api";
export function LocalityImport() {
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState(""),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  return (
    <section className="mt-5 space-y-3 border-t border-border pt-5">
      <h2 className="font-semibold">Contract Medicare locality rates</h2>
      <p className="text-sm text-muted-foreground">
        Locality-adjusted CMS payment amounts; GPCI already included. Contract reference imports do
        not change legacy underpayment lookups.
      </p>
      <p className="text-sm">
        CSV: year, locality, cpt, modifier, nonfacility_rate, facility_rate, mult_proc_indicator,
        version, source (official CMS URL).
      </p>
      {message && <Alert kind={error ? "error" : "success"}>{message}</Alert>}
      <Button variant="secondary" disabled={busy} onClick={() => file.current?.click()}>
        <FileUp className="h-4 w-4" />
        Import CMS locality rates
      </Button>
      <input
        type="file"
        accept=".csv"
        hidden
        ref={file}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          try {
            const r = await invoke<{ rows: number }>("contracts", {
              action: "localities",
              csv: await f.text(),
            });
            setError(false);
            setMessage(`${r.rows} contract reference rates imported.`);
          } catch (e) {
            setError(true);
            setMessage(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </section>
  );
}

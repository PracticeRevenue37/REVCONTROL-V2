import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { ensureStepUp } from "@/lib/security-client";
import { Alert, Button, Card, Field, Input, Loadable } from "@/components/ui";
import { BOOKING_TZ, WEEKDAYS, isYmd, validateSettings, type BookingSettings, type Range } from "@/lib/booking/hours";

type Row = { on: boolean; ranges: Range[] };
type Form = { rows: Row[]; blocked: string[]; notice: string; link: string };
const DEFAULT_RANGE: Range = { start: "09:00", end: "17:00" };

type Loaded = { weekly_hours: Record<string, Range[]>; blocked_dates: string[]; min_notice_minutes: number; meeting_link: string };
const toForm = (d: Loaded): Form => ({
  rows: WEEKDAYS.map((_, i) => {
    const ranges = d.weekly_hours?.[String(i)] ?? [];
    return { on: ranges.length > 0, ranges: ranges.length ? ranges : [{ ...DEFAULT_RANGE }] };
  }),
  blocked: [...(d.blocked_dates ?? [])].sort(),
  notice: String(d.min_notice_minutes ?? 240),
  link: d.meeting_link ?? "",
});
export const formToSettings = (f: Form): BookingSettings => ({
  weekly_hours: Object.fromEntries(f.rows.map((r, i) => [String(i), r.on ? r.ranges : []]).filter(([, v]) => (v as Range[]).length)),
  blocked_dates: f.blocked,
  min_notice_minutes: Number(f.notice),
  meeting_link: f.link.trim(),
});

/** Admin > Settings > Booking: weekly hours, blocked dates, minimum notice and the single meeting link. */
export function BookingSettingsCard() {
  const state = useAsync(async () => {
    const { data, error } = await supabase.from("booking_settings").select("weekly_hours,blocked_dates,min_notice_minutes,meeting_link").maybeSingle();
    if (error) throw new Error("Booking settings are awaiting the reviewed database setup.");
    return data ? toForm(data as Loaded) : null;
  }, []);
  return (
    <Card title="Booking" subtitle={`30-minute meetings · time zone ${BOOKING_TZ} (fixed)`}>
      <Loadable state={state}>{(initial) => (initial ? <Editor initial={initial} /> : <Alert kind="info">Booking settings are not installed yet.</Alert>)}</Loadable>
    </Card>
  );
}

function Editor({ initial }: { initial: Form }) {
  const [f, setF] = useState<Form>(initial);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const setRow = (i: number, row: Row) => setF({ ...f, rows: f.rows.map((r, j) => (j === i ? row : r)) });
  const save = async () => {
    setMsg(null);
    const s = formToSettings(f);
    const bad = validateSettings(s);
    if (bad) return setMsg({ kind: "error", text: bad });
    setBusy(true);
    try {
      await ensureStepUp();
      await rpc("booking_settings_save", { p: s });
      setMsg({ kind: "success", text: "Saved and logged." });
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Could not save." });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Weekly hours (Eastern Time)</legend>
        {f.rows.map((row, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-start">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={row.on} onChange={(e) => setRow(i, { ...row, on: e.target.checked })} />
              {WEEKDAYS[i]}
            </label>
            {row.on ? (
              <div className="space-y-2">
                {row.ranges.map((r, k) => (
                  <div key={k} className="flex flex-wrap items-center gap-2">
                    <Input aria-label={`${WEEKDAYS[i]} start ${k + 1}`} type="time" step={1800} value={r.start} onChange={(e) => setRow(i, { ...row, ranges: row.ranges.map((x, j) => (j === k ? { ...x, start: e.target.value } : x)) })} />
                    <span>to</span>
                    <Input aria-label={`${WEEKDAYS[i]} end ${k + 1}`} type="time" step={1800} value={r.end} onChange={(e) => setRow(i, { ...row, ranges: row.ranges.map((x, j) => (j === k ? { ...x, end: e.target.value } : x)) })} />
                    {row.ranges.length > 1 && (
                      <Button type="button" variant="ghost" onClick={() => setRow(i, { ...row, ranges: row.ranges.filter((_, j) => j !== k) })}>Remove</Button>
                    )}
                  </div>
                ))}
                <Button type="button" variant="ghost" onClick={() => setRow(i, { ...row, ranges: [...row.ranges, { start: "13:00", end: "17:00" }] })}>Add time range</Button>
              </div>
            ) : (
              <span className="text-sm text-muted-foreground">Off</span>
            )}
          </div>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Minimum notice (minutes)">
          <Input type="number" min={0} max={43200} value={f.notice} onChange={(e) => setF({ ...f, notice: e.target.value })} />
        </Field>
        <Field label="Meeting link (Teams or Zoom)" hint="One secure https:// link used for every call.">
          <Input type="url" value={f.link} maxLength={300} onChange={(e) => setF({ ...f, link: e.target.value })} />
        </Field>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold">Blocked dates</p>
        <div className="flex flex-wrap items-center gap-2">
          <Input aria-label="Date to block" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Button type="button" variant="secondary" disabled={!isYmd(date) || f.blocked.includes(date)} onClick={() => { setF({ ...f, blocked: [...f.blocked, date].sort() }); setDate(""); }}>Block date</Button>
        </div>
        <ul className="mt-2 flex flex-wrap gap-2">
          {f.blocked.map((d) => (
            <li key={d} className="flex items-center gap-1 rounded-md border px-2 py-1 text-sm">
              {d}
              <Button type="button" variant="ghost" aria-label={`Unblock ${d}`} onClick={() => setF({ ...f, blocked: f.blocked.filter((x) => x !== d) })}>×</Button>
            </li>
          ))}
          {!f.blocked.length && <li className="text-sm text-muted-foreground">No blocked dates</li>}
        </ul>
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button loading={busy} onClick={save}>Save booking settings</Button>
    </div>
  );
}

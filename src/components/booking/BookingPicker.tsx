import { useMemo, useState, type FormEvent } from "react";
import { useAuth } from "@/lib/auth";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { BOOKING_TOPICS, bookingContactSchema, type BookedCall } from "@/lib/booking/schema";
import { addDays, easternYmd, formatSlot, MAX_WINDOW_DAYS } from "@/lib/booking/hours";
import { bookCall, groupByEasternDay, loadAvailability, rescheduleCall } from "@/lib/booking/client";
import { BOOKING_URL } from "@/lib/constants";

const monthStart = (ymd: string) => `${ymd.slice(0, 7)}-01`;
const shiftMonth = (ymd: string, n: number) => {
  const d = new Date(`${monthStart(ymd)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
const timeLabel = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));

/** Month calendar of available days, 30-minute times in Eastern Time. Used to book and to reschedule. */
export function BookingPicker({
  reschedule,
  defaultTopic = "review call",
  onDone,
}: {
  reschedule?: BookedCall;
  defaultTopic?: (typeof BOOKING_TOPICS)[number];
  onDone: () => void;
}) {
  const { ctx, session } = useAuth();
  const flag = useAsync(
    () => rpc<boolean>("feature_enabled", { p_flag: "call_requests", p_org: ctx?.org_id ?? null }),
    [ctx?.org_id],
  );
  const today = easternYmd(new Date());
  const [month, setMonth] = useState(monthStart(today));
  const from = month > today ? month : today;
  const to = (() => {
    const end = addDays(shiftMonth(month, 1), -1);
    const cap = addDays(from, MAX_WINDOW_DAYS);
    return end < cap ? end : cap;
  })();
  const avail = useAsync(async () => {
    const r = await loadAvailability(from, to);
    return groupByEasternDay(r.slots);
  }, [from, to, flag.data]);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [contact, setContact] = useState<{ name: string; practice: string; email: string; phone: string; topic: (typeof BOOKING_TOPICS)[number] }>({
    name: ctx?.full_name ?? "",
    practice: ctx?.org_name ?? "",
    email: session?.user.email ?? "",
    phone: "",
    topic: reschedule?.topic === "onboarding call" ? "onboarding call" : defaultTopic,
  });
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const days = avail.data ?? {};
  const grid = useMemo(() => {
    const first = new Date(`${month}T00:00:00Z`);
    const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    const cells: (string | null)[] = Array(first.getUTCDay()).fill(null);
    for (let i = 1; i <= count; i++) cells.push(`${month.slice(0, 7)}-${String(i).padStart(2, "0")}`);
    return cells;
  }, [month]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!slot) return setError("Choose a day and a time.");
    setBusy(true);
    try {
      const k = key ?? crypto.randomUUID();
      setKey(k);
      if (reschedule) {
        await rescheduleCall(reschedule.id, slot, k);
      } else {
        const parsed = bookingContactSchema.safeParse({ ...contact, slot });
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? "Check your contact details.");
          return;
        }
        await bookCall(parsed.data, k);
      }
      onDone();
    } catch (err) {
      setKey(null);
      setError(err instanceof Error ? err.message : "We couldn't complete that. Please try again.");
      avail.reload(true);
      setSlot(null);
    } finally {
      setBusy(false);
    }
  };

  if (!session) return <Alert kind="info">Please sign in to book a call.</Alert>;
  if (flag.data !== true)
    return (
      <Alert kind="info">
        {flag.loading ? (
          "Checking call availability…"
        ) : BOOKING_URL ? (
          <>
            Online booking is not open yet. <a href={BOOKING_URL} target="_blank" rel="noopener noreferrer" className="underline">Book through our scheduling page</a>.
          </>
        ) : (
          "Booking is not open yet. Please contact our team."
        )}
      </Alert>
    );
  return (
    <form onSubmit={submit} className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Please don't include any patient information. Times are in Eastern Time.
      </p>
      <div role="group" aria-label="Choose a day">
        <div className="mb-2 flex items-center justify-between">
          <Button type="button" variant="ghost" disabled={month <= monthStart(today)} onClick={() => { setMonth(shiftMonth(month, -1)); setDay(null); setSlot(null); }}>
            Previous
          </Button>
          <strong aria-live="polite">
            {new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${month}T00:00:00Z`))}
          </strong>
          <Button type="button" variant="ghost" onClick={() => { setMonth(shiftMonth(month, 1)); setDay(null); setSlot(null); }}>
            Next
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground" aria-hidden="true">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d}>{d}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {grid.map((d, i) =>
            d === null ? (
              <span key={`b${i}`} />
            ) : days[d] ? (
              <button
                key={d}
                type="button"
                aria-pressed={day === d}
                aria-label={`${d}, ${days[d].length} times available`}
                onClick={() => { setDay(d); setSlot(null); }}
                className={`rounded-md border px-0 py-2 text-sm font-medium ${day === d ? "bg-foreground text-background" : "hover:bg-muted"}`}
              >
                {Number(d.slice(8))}
              </button>
            ) : (
              <span key={d} aria-hidden="true" className="py-2 text-center text-sm text-muted-foreground/40">{Number(d.slice(8))}</span>
            ),
          )}
        </div>
        {avail.loading && <p className="mt-2 text-sm text-muted-foreground">Loading available days…</p>}
        {avail.error && <Alert kind="error">{avail.error}</Alert>}
        {!avail.loading && !avail.error && !Object.keys(days).length && (
          <p className="mt-2 text-sm text-muted-foreground">No times are open this month. Try the next month.</p>
        )}
      </div>
      {day && (
        <div role="group" aria-label={`Times on ${day}`}>
          <p className="mb-2 text-sm font-medium">Available times (Eastern Time)</p>
          <div className="flex flex-wrap gap-2">
            {(days[day] ?? []).map((s) => (
              <Button key={s} type="button" variant={slot === s ? "primary" : "secondary"} aria-pressed={slot === s} onClick={() => { setSlot(s); setKey(null); }}>
                {timeLabel(s)}
              </Button>
            ))}
          </div>
        </div>
      )}
      {slot && <p className="text-sm" role="status">Selected: {formatSlot(slot)}</p>}
      {!reschedule && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["name", "Business contact name"],
                ["practice", "Practice name"],
                ["email", "Work email"],
                ["phone", "Phone"],
              ] as const
            ).map(([k, label]) => (
              <Field key={k} label={label} required>
                <Input
                  required
                  type={k === "email" ? "email" : k === "phone" ? "tel" : "text"}
                  value={contact[k]}
                  maxLength={k === "practice" ? 200 : k === "email" ? 254 : 100}
                  onChange={(e) => { setContact({ ...contact, [k]: e.target.value }); setKey(null); }}
                />
              </Field>
            ))}
          </div>
          <Field label="Topic">
            <Select
              options={[...BOOKING_TOPICS]}
              value={contact.topic}
              onChange={(e) => { setContact({ ...contact, topic: e.target.value as (typeof BOOKING_TOPICS)[number] }); setKey(null); }}
            />
          </Field>
        </>
      )}
      {error && <Alert kind="error">{error}</Alert>}
      <Button type="submit" loading={busy} disabled={busy || !slot}>
        {reschedule ? "Reschedule call" : "Book call"}
      </Button>
    </form>
  );
}

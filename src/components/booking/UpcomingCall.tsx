import { useState } from "react";
import { Alert, Button, Card, Modal } from "@/components/ui";
import { BookingPicker } from "./BookingPicker";
import { buildIcs } from "@/lib/booking/ics";
import { formatSlot } from "@/lib/booking/hours";
import { cancelCall, loadMyCall } from "@/lib/booking/client";
import { useAsync } from "@/lib/hooks";
import type { BookedCall } from "@/lib/booking/schema";

function download(call: BookedCall) {
  const ics = buildIcs({ uid: call.id, startIso: call.slot_start, link: call.meeting_link ?? "" });
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "revcontrol-call.ics";
  a.click();
  URL.revokeObjectURL(url);
}

/** The practice's one upcoming call with Add to calendar, Reschedule and Cancel. `variant="page"` is the "You're booked" view. */
export function UpcomingCall({ variant = "card", justBooked = false }: { variant?: "card" | "page"; justBooked?: boolean }) {
  const mine = useAsync(() => loadMyCall(), []);
  const [mode, setMode] = useState<"none" | "reschedule" | "cancel">("none");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const call = mine.data?.call ?? null;

  if (mine.loading) return null;
  if (mine.error || !mine.data?.ok) return variant === "page" ? <Alert kind="info">Booking is not available right now.</Alert> : null;
  if (!call)
    return variant === "page" ? (
      <Card title="No upcoming call">
        {msg && <Alert kind="success">{msg}</Alert>}
        <p className="mb-3 text-sm">You don't have a call booked.</p>
        <Button onClick={() => setMode("reschedule")}>Book a call</Button>
        <Modal open={mode === "reschedule"} onClose={() => setMode("none")} title="Book a call" wide>
          <BookingPicker onDone={() => { setMode("none"); mine.reload(); }} />
        </Modal>
      </Card>
    ) : null;

  const cancel = async () => {
    setBusy(true);
    setErr(null);
    try {
      await cancelCall(call.id);
      setMode("none");
      setMsg("Your call was cancelled. We've emailed you a confirmation.");
      mine.reload(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "We couldn't cancel. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title={variant === "page" && justBooked ? "You're booked" : "Your upcoming call"}>
      <div className="space-y-2" role="region" aria-label="Upcoming call">
        {msg && <Alert kind="success">{msg}</Alert>}
        <p className="text-lg font-semibold">{formatSlot(call.slot_start)}</p>
        <p className="text-sm text-muted-foreground">30 minutes · {call.topic} · Times are in Eastern Time</p>
        {call.meeting_link ? (
          <p className="text-sm">
            Meeting link:{" "}
            <a href={call.meeting_link} target="_blank" rel="noopener noreferrer" className="underline break-all">{call.meeting_link}</a>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">We'll send your meeting link before the call.</p>
        )}
        {variant === "page" && <p className="text-sm">Booked for {call.practice_name} · contact {call.name}</p>}
        <div className="flex flex-wrap gap-2 pt-2">
          <Button variant="secondary" onClick={() => download(call)}>Add to calendar</Button>
          <Button variant="secondary" onClick={() => setMode("reschedule")}>Reschedule</Button>
          <Button variant="danger" onClick={() => setMode("cancel")}>Cancel</Button>
        </div>
      </div>
      <Modal open={mode === "reschedule"} onClose={() => setMode("none")} title="Reschedule your call" wide>
        <BookingPicker reschedule={call} onDone={() => { setMode("none"); setMsg("Your call was rescheduled. We've emailed you the new time."); mine.reload(true); }} />
      </Modal>
      <Modal
        open={mode === "cancel"}
        onClose={() => setMode("none")}
        title="Cancel this call?"
        footer={<><Button variant="ghost" onClick={() => setMode("none")}>Keep call</Button><Button variant="danger" loading={busy} onClick={cancel}>Cancel call</Button></>}
      >
        <p className="text-sm">{formatSlot(call.slot_start)} will be released.</p>
        {err && <Alert kind="error">{err}</Alert>}
      </Modal>
    </Card>
  );
}

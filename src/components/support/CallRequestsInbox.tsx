import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { formatSlot } from "@/lib/booking/hours";
import { Alert, Button, Loadable, Modal } from "@/components/ui";
import { ADMIN_CANCEL_CONFIRM, adminCancelAllowed } from "@/lib/booking/admin-cancel";

type RequestRow = {
  id: string;
  name: string;
  practice_name: string;
  email: string;
  phone: string;
  preferred_day: string;
  window_start: string;
  window_end: string;
  timezone: string;
  topic: string;
  status: string;
  slot_start: string | null;
};
const COLUMNS =
  "id,name,practice_name,email,phone,preferred_day,window_start,window_end,timezone,topic,status,slot_start";
const SLOT_MS = 30 * 60_000;

/** Upcoming calls get Mark done, No-show and (while the slot has not ended) Cancel call. */
export function BookedCalls({
  rows,
  past,
  cancellable = false,
  onChanged,
}: {
  rows: RequestRow[];
  past: boolean;
  cancellable?: boolean;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cancelFor, setCancelFor] = useState<RequestRow | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const cancelBooking = async () => {
    if (!cancelFor) return;
    setCancelBusy(true);
    setErr(null);
    try {
      await rpc("admin_call_cancel", { p_id: cancelFor.id });
      setCancelFor(null);
      onChanged();
    } catch (e) {
      setCancelFor(null);
      setErr(
        e instanceof Error && e.message.includes("CALL_NOT_FOUND")
          ? "That call has already ended or changed. The list has been refreshed."
          : "Could not cancel the call. Please try again.",
      );
      onChanged();
    } finally {
      setCancelBusy(false);
    }
  };
  const mark = async (id: string, status: "Done" | "NoShow") => {
    setBusy(id + status);
    setErr(null);
    try {
      await rpc("call_set_status", { p_id: id, p_status: status });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not update the call.");
    } finally {
      setBusy(null);
    }
  };
  if (!rows.length) return <p className="text-sm text-muted-foreground">{past ? "No past calls need an outcome." : "No upcoming calls"}</p>;
  return (
    <div className="divide-y divide-border">
      {err && <Alert kind="error">{err}</Alert>}
      {rows.map((r) => (
        <article key={r.id} className="grid gap-2 py-3 break-words sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div>
            <h4 className="font-semibold">
              {r.practice_name} — {formatSlot(r.slot_start!)}
            </h4>
            <p className="text-sm">
              {r.name} · {r.email} · {r.phone} · {r.topic} · {r.status}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" loading={busy === r.id + "Done"} onClick={() => mark(r.id, "Done")}>
              Mark done
            </Button>
            <Button variant="secondary" loading={busy === r.id + "NoShow"} onClick={() => mark(r.id, "NoShow")}>
              No-show
            </Button>
            {cancellable && adminCancelAllowed(r.status, r.slot_start) && (
              <Button variant="danger" onClick={() => setCancelFor(r)}>
                Cancel call
              </Button>
            )}
          </div>
        </article>
      ))}
      <Modal
        open={cancelFor !== null}
        onClose={() => setCancelFor(null)}
        title="Cancel this call?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelFor(null)}>
              Keep call
            </Button>
            <Button variant="danger" loading={cancelBusy} onClick={cancelBooking}>
              Cancel call
            </Button>
          </>
        }
      >
        {cancelFor && (
          <p className="text-sm">
            {cancelFor.practice_name} · {formatSlot(cancelFor.slot_start!)}. {ADMIN_CANCEL_CONFIRM}
          </p>
        )}
      </Modal>
    </div>
  );
}

export function CallRequestsInbox() {
  const list = useAsync(async () => {
    const { data, error } = await supabase
      .from("call_requests")
      .select(COLUMNS)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error("Call requests are awaiting the reviewed database setup.");
    return data as RequestRow[];
  }, []);
  return (
    <section aria-label="Call requests">
      <Loadable state={list}>
        {(rows) => {
          const now = Date.now();
          const booked = rows.filter((r) => r.status === "Booked" && r.slot_start);
          const byStart = (a: RequestRow, b: RequestRow) => (a.slot_start! < b.slot_start! ? -1 : 1);
          const upcoming = booked.filter((r) => new Date(r.slot_start!).getTime() + SLOT_MS > now).sort(byStart);
          const awaiting = booked.filter((r) => new Date(r.slot_start!).getTime() + SLOT_MS <= now).sort(byStart);
          const legacy = rows.filter((r) => !r.slot_start);
          return (
            <>
              <h2 className="mb-3 text-lg font-semibold">Upcoming calls</h2>
              <BookedCalls rows={upcoming} past={false} cancellable onChanged={() => list.reload(true)} />
              {awaiting.length > 0 && (
                <>
                  <h3 className="mt-5 mb-2 font-semibold">Past calls awaiting an outcome</h3>
                  <BookedCalls rows={awaiting} past onChanged={() => list.reload(true)} />
                </>
              )}
              <h2 className="mt-8 mb-3 text-lg font-semibold">Call requests</h2>
              <div className="divide-y divide-border">
                {!legacy.length && <p>No call requests</p>}
                {legacy.map((r) => (
                  <article key={r.id} className="py-4 break-words">
                    <h3 className="font-semibold">
                      {r.practice_name} — {r.status}
                    </h3>
                    <p>
                      {r.name} · {r.email} · {r.phone}
                    </p>
                    <p>
                      {r.preferred_day} {r.window_start}–{r.window_end} ({r.timezone}) · {r.topic}
                    </p>
                  </article>
                ))}
              </div>
            </>
          );
        }}
      </Loadable>
      {list.error && <Alert kind="info">{list.error}</Alert>}
    </section>
  );
}

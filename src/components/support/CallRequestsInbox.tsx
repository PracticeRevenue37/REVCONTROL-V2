import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { Alert, Loadable } from "@/components/ui";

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
};
export function CallRequestsInbox() {
  const list = useAsync(async () => {
    const { data, error } = await supabase
      .from("call_requests")
      .select(
        "id,name,practice_name,email,phone,preferred_day,window_start,window_end,timezone,topic,status",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Call requests are awaiting the reviewed database setup.");
    return data as RequestRow[];
  }, []);
  return (
    <section aria-label="Call requests">
      <h2 className="mb-3 text-lg font-semibold">Call requests</h2>
      <Loadable state={list}>
        {(rows) => (
          <div className="divide-y divide-border">
            {!rows.length && <p>No call requests</p>}
            {rows.map((r) => (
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
        )}
      </Loadable>
      {list.error && <Alert kind="info">{list.error}</Alert>}
    </section>
  );
}

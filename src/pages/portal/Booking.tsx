import { useSearchParams } from "@/lib/router-compat";
import { PageHeader } from "@/components/ui";
import { UpcomingCall } from "@/components/booking/UpcomingCall";

/** "You're booked": details, Add to calendar, Reschedule and Cancel. Reached from booking, emails and the dashboard. */
export default function Booking() {
  const [q] = useSearchParams();
  return (
    <div>
      <PageHeader title="Your call" subtitle="Please don't share patient information on the call request." />
      <UpcomingCall variant="page" justBooked={q.get("booked") === "1"} />
    </div>
  );
}

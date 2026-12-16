import { useState } from "react";
import { Alert } from "@/components/ui";
import { BookingPicker } from "@/components/booking/BookingPicker";
import { LinkButton } from "@/components/ui";

/** "Book a review call": real 30-minute slots. Replaces the old preferred-window request form. */
export function CallRequestForm() {
  const [done, setDone] = useState(false);
  if (done)
    return (
      <div role="status" className="space-y-3">
        <Alert kind="success">You're booked. We've emailed your confirmation.</Alert>
        <LinkButton to="/app/booking">View my call</LinkButton>
      </div>
    );
  return <BookingPicker onDone={() => setDone(true)} />;
}

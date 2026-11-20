# Task 5 — booking preview and latency

VITE_BOOKING_URL is set in both development/production mode config to `https://calendly.com/revlensucontrolbilling/30min`. Report buttons open it in a new tab and retain the existing call-request form/confirmation; a missing URL still uses the form. The printable CTA is now a link, and the same-host PDF renderer adds a HTTPS booking annotation. The real Summit PDF path remains blocked by absent report_pdf_bundle; no PDF was published or generated for Summit.

The 13 November call was created16:19:41.808 UTC and marked sent17:17:05.044 UTC: **57m23.236s**. These correspond to21:19 and22:17 in UTC+5; the job runs at minute17 hourly, explaining the queue delay. `sent_at` marks provider acceptance, not measured arrival in the inbox.

After durable request save, preview code attempts ONLY that request's leased outbox item immediately, rather than waiting for the hourly batch. Failed dispatch leaves the accepted record queued; existing lease/idempotency and retry behavior remain. No unrelated outbox messages are selected, and no mail was sent in this task.

Offline tests validate target filtering, successful immediate dispatch and durable acceptance when provider delivery fails. A strict “arrives within2 minutes” SLA is **not certified**: provider delay/outage and the remaining hourly failure retry can exceed2 minutes. No scheduler SQL was changed or permission bypass added. Need allowlisted plus-address hosted inbox acceptance and an approved resilient ≤2-minute retry design before promising that bound.
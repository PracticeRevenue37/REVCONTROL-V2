# Eight-page source comparison — review only

Source: UControl_Billing_BAA_Practice_Analysis_Tool.pdf; eight pages; SHA-256 5a92c0bc7d5d33e024a3bd9fe06e82f0d284837473497f901a09d441550266f0.

Compared saved 2026-11-10.source-review.txt against independent pypdf extraction of every page. Removed only title, Nov10/@Touseef byline, repeated footer/page numbers and layout whitespace.

Sections 1–9 prose: exact word/punctuation match after whitespace normalization; no inserted, omitted or changed legal wording.

Signature table: nine placeholders identical. Raw extraction gives six ordering differences: client_entity_name moves around the wrapped UControl entity line; each '(Client)' label moves around the NPI/IP cell values. These are table-layout serialization differences, not missing words or changed cells. pdftotext -layout and rendered page8 confirm the saved column/cell assignments.

Canonical inactive module now exists at src/data/baa/2026-11-10.ts. Hash: 91de0aff019b9bca64466509b1c2bbae2a421f3ba0f50af76df6657b5e177bb0. Explicit table cells preserve every source name/value and all nine placeholders. Source PDF hash remains separate and unchanged.

Fiza confirmed lawyer approval and final $5,000/$25,000 amounts. Only four enclosing square brackets removed; full legal diff is pdf-to-approved.diff. The complete current-app versus approved-text diff is current-app-to-approved.diff. No active signing/version change, SQL, provider calls or publication.

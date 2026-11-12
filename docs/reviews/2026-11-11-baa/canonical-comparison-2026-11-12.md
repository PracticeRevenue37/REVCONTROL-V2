# Eight-page source comparison — review only

Source: UControl_Billing_BAA_Practice_Analysis_Tool.pdf; eight pages; SHA-256 5a92c0bc7d5d33e024a3bd9fe06e82f0d284837473497f901a09d441550266f0.

Compared saved 2026-11-10.source-review.txt against independent pypdf extraction of every page. Removed only title, Nov10/@Touseef byline, repeated footer/page numbers and layout whitespace.

Sections 1–9 prose: exact word/punctuation match after whitespace normalization; no inserted, omitted or changed legal wording.

Signature table: nine placeholders identical. Raw extraction gives six ordering differences: client_entity_name moves around the wrapped UControl entity line; each '(Client)' label moves around the NPI/IP cell values. These are table-layout serialization differences, not missing words or changed cells. pdftotext -layout and rendered page8 confirm the saved column/cell assignments.

Canonical implementation serialization/hash remains UNFIXED: no new application text module exists yet. Keep this comparison separate from the source PDF hash, and use explicit table cells in the canonical module rather than extraction reading order.

Bracketed amounts unchanged and unconfirmed. No signing, SQL, provider calls, or publication.

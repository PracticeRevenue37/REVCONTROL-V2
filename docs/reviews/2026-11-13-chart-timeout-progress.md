# Chart timeout and sample progress correction

Code only; no database changes, AI calls, retries of stored failures or publication.

- One visit per tick replaces the multi-visit loop.
- Chart request timeout is capped at 30 seconds, shortened when necessary to leave five seconds of the existing step deadline for persistence. Preflight/setup still consumes part of that step.
- Chart-only timeout transport replay is disabled; non-timeout transport behavior and summary transport are unchanged.
- Existing invalid `ai_reviews` TIMEOUT records supply persistent attempt counts. Attempts one and two release the claim and leave the visit pending; attempt three creates the existing unavailable/manual-QA fallback. Three saved timeouts prevent a fourth provider attempt, including recovery after a finalization error.
- Lookup/save failures no longer manufacture unavailable findings; claim release allows later maintenance recovery.
- Sample refresh runs every four seconds in running/awaiting-notes states, on return to the page, and through Refresh. Successful reviewed, failed and pending counts remain visible in coder-QA state.

Read-only request check: `2e95da86` is qa_pending, with 14 ai_done and 6 ai_failed, all six TIMEOUT. Those stored failures are final for automatic scheduling; nothing resets them here.

Verification: synthetic timeout budget/attempt/history/save/success tests, existing queue/off-switch/transport regression tests, and synthetic automatic/manual screen refresh at 390/1024/1440. No runtime errors or horizontal page overflow in the screen checks. The earlier stale counter's historical cause remains unproven; the existing running-state polling worked with synthetic responses, and awaiting-state/focus/manual refresh now cover additional stale states.

No SQL or secrets required. Live provider/deployment acceptance was not performed. Timeout attempts may be billed without a usable response. Existing monitoring SQL/schedule deployment prerequisite remains unchanged.
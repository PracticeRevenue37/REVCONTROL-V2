# Automatic sign-out record (proposal, not applied)

- fix.sql: one new table + one write function. Table: RLS on, no policies, revoked from PUBLIC, anon, authenticated, sandbox_exec; service_role has read-only access. Only the owner-executed function writes.
- Writes only through security_record_auto_signout(reason): validates the caller's own token (auth.uid(), session_id), accepts no target account/session, and refuses missing identity or session. Fixed non-null reason codes only.
- Stored: generated event number, reason code and server time only. No account/session IDs, email, name, IP, device or free text. This corrects the earlier proposal's identifying IDs.
- Privacy trade-off: records cannot be attributed to an account or deduplicated by session. This is a caller-reported event, not independent proof of an automatic sign-out; a revoked/expired token or network outage may prevent recording. Code must submit once per automatic sign-out and never block sign-out on recording failure.
- Code change needed after approval: in src/lib/auth.tsx call the function with the reason code BEFORE supabase.auth.signOut (the token no longer works afterwards); ignore its errors so sign-out is never blocked. Extend tests/sql/role_isolation_matrix.sql for the new table and function.
- undo.sql: drops the function and the table.

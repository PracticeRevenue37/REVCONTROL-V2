# Automatic sign-out record (proposal, not applied)

- fix.sql: one new table + one write function. Table: RLS on, no policies, revoked from PUBLIC, anon, authenticated, sandbox_exec; service_role only.
- Writes only through security_record_auto_signout(reason): uses the caller's own token (auth.uid(), session_id); a signed-out caller is refused; fixed reason codes; one row per session per reason.
- Stored: account id, session id, reason code, time. No email, name, IP, device, free text.
- Code change needed after approval: in src/lib/auth.tsx call the function with the reason code BEFORE supabase.auth.signOut (the token no longer works afterwards); ignore its errors so sign-out is never blocked. Extend tests/sql/role_isolation_matrix.sql for the new table and function.
- undo.sql: drops the function and the table.

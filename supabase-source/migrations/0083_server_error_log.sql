-- Fixed-field server/RPC error log: code, function name, time, org id. No messages, bodies, PHI or keys.
-- Roles: admin = SELECT; practice_owner, practice_member, coder, sales = no access. Only the server (service_role) writes.
CREATE TABLE public.server_errors (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL CHECK (source IN ('rpc','service','request','test')),
  fn text NOT NULL CHECK (fn ~ '^[A-Za-z0-9_./: -]{1,120}$'),
  code text NOT NULL CHECK (code ~ '^[A-Za-z0-9_]{1,40}$'),
  org_id uuid
);
GRANT SELECT ON public.server_errors TO authenticated;
GRANT ALL ON public.server_errors TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.server_errors_id_seq TO service_role;
ALTER TABLE public.server_errors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read server errors" ON public.server_errors FOR SELECT TO authenticated USING (public.is_admin());
CREATE INDEX server_errors_at_idx ON public.server_errors (at DESC);
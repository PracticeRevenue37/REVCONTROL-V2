CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL DEFAULT auth.uid(),
  author_name text,
  is_staff boolean NOT NULL DEFAULT false,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO authenticated;
GRANT SELECT, INSERT ON public.support_messages TO authenticated;
GRANT ALL ON public.support_tickets, public.support_messages TO service_role;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_support_staff() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.current_app_role()::text IN ('admin','sales')
$$;

CREATE POLICY "practice reads own tickets" ON public.support_tickets FOR SELECT TO authenticated
  USING (public.is_practice_user(org_id) OR public.is_support_staff());
CREATE POLICY "practice opens tickets" ON public.support_tickets FOR INSERT TO authenticated
  WITH CHECK (public.is_practice_user(org_id) AND created_by = auth.uid() AND status = 'open');
CREATE POLICY "update ticket status" ON public.support_tickets FOR UPDATE TO authenticated
  USING (public.is_practice_user(org_id) OR public.is_support_staff())
  WITH CHECK (public.is_practice_user(org_id) OR public.is_support_staff());

CREATE POLICY "read messages" ON public.support_messages FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = ticket_id
    AND (public.is_practice_user(t.org_id) OR public.is_support_staff())));
CREATE POLICY "write messages" ON public.support_messages FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = ticket_id
    AND ((public.is_practice_user(t.org_id) AND is_staff = false) OR (public.is_support_staff() AND is_staff = true))));

CREATE OR REPLACE FUNCTION public.support_touch_ticket() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.support_tickets SET updated_at = now(),
    status = CASE WHEN NEW.is_staff THEN 'answered' ELSE 'open' END
  WHERE id = NEW.ticket_id;
  RETURN NEW;
END $$;
CREATE TRIGGER support_message_touch AFTER INSERT ON public.support_messages
  FOR EACH ROW EXECUTE FUNCTION public.support_touch_ticket();
CREATE INDEX ON public.support_tickets (org_id, updated_at DESC);
CREATE INDEX ON public.support_messages (ticket_id, created_at);
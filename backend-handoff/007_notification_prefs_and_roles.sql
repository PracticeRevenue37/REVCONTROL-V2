-- Items 20 and 21: notification preferences; owners change member roles (logged).
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  report_ready boolean NOT NULL DEFAULT true, upload_problem boolean NOT NULL DEFAULT true,
  reminders boolean NOT NULL DEFAULT true, support_replies boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.notification_preferences TO authenticated;
GRANT ALL ON public.notification_preferences TO service_role;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own prefs read" ON public.notification_preferences FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own prefs insert" ON public.notification_preferences FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "own prefs update" ON public.notification_preferences FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
-- queue_email() should skip a recipient whose matching preference is false (security emails are never skipped).

CREATE OR REPLACE FUNCTION public.owner_set_member_role(p_user uuid, p_role app_role) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o uuid := my_org_id();
BEGIN
  IF NOT is_org_owner(o) THEN RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501'; END IF;
  IF p_role NOT IN ('practice_owner','practice_member') THEN RAISE EXCEPTION 'Invalid role'; END IF;
  IF p_user = auth.uid() AND p_role <> 'practice_owner'
     AND NOT EXISTS (SELECT 1 FROM profiles WHERE org_id = o AND role = 'practice_owner' AND id <> p_user) THEN
    RAISE EXCEPTION 'A practice needs at least one owner.'; END IF;
  UPDATE profiles SET role = p_role WHERE id = p_user AND org_id = o;
  IF NOT FOUND THEN RAISE EXCEPTION 'Member not found'; END IF;
  PERFORM log_event('member_role_changed:' || p_role, 'profiles', p_user);
END $$;
GRANT EXECUTE ON FUNCTION public.owner_set_member_role(uuid, app_role) TO authenticated;

-- Item 4: email changes take effect only after the new address is confirmed; old address gets a notice.
-- Auth setting (not SQL): turn ON "Secure email change" so BOTH old and new addresses must confirm.
-- Notice to the old address, queued via the existing outbox:
CREATE OR REPLACE FUNCTION public.notify_email_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email AND OLD.email IS NOT NULL THEN
    PERFORM public.queue_email((SELECT org_id FROM profiles WHERE id = NEW.id), 'email_changed', '{}'::jsonb,
      'email_changed:' || NEW.id || ':' || extract(epoch FROM now())::bigint, OLD.email);
  END IF;
  RETURN NEW;
END $$;
-- Supabase allows app triggers on auth.users for lifecycle handling:
DROP TRIGGER IF EXISTS on_email_changed ON auth.users;
CREATE TRIGGER on_email_changed AFTER UPDATE OF email ON auth.users FOR EACH ROW EXECUTE FUNCTION public.notify_email_change();
-- Add an 'email_changed' template to send-email: "The email on your account was changed. If this wasn't you, contact support." (no PHI).

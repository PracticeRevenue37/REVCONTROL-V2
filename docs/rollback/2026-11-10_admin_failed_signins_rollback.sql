-- Disable the additive capability without deleting its definition or historical events.
REVOKE ALL ON FUNCTION public.admin_failed_signins() FROM PUBLIC,anon,authenticated;
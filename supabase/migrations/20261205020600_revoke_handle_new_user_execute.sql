-- Forward-only security hardening migration:
-- Revoke default PUBLIC, anon, and authenticated EXECUTE grants from the
-- SECURITY DEFINER auth signup trigger function public.handle_new_user().
-- Trigger execution via on_auth_user_created remains intact.

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;

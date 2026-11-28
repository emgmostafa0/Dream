-- This Supabase event-trigger function runs automatically on DDL. It is not an RPC.
-- Keep PostgREST roles from invoking an internal SECURITY DEFINER function directly.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

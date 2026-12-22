-- DMA 26 Chat: least-privilege trigger functions and tidy profile-photo policies.
-- SECURITY DEFINER RPCs that the browser calls remain authenticated-only and
-- enforce auth.uid(), membership, or the trusted app_metadata admin claim.
-- Trigger functions are not RPC endpoints and must not be executable by clients.

revoke all on function public.dma26_notify_new_message() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.make_group_creator_admin() from public, anon, authenticated;
revoke all on function public.rls_auto_enable() from public, anon, authenticated;

-- The notification trigger references public objects with explicit schemas.
alter function public.dma26_notify_new_message() set search_path = '';

-- Keep one clear owner-only write policy for each profile-picture operation.
drop policy if exists "Users upload their own profile pictures" on storage.objects;
drop policy if exists "Users update their own profile pictures" on storage.objects;
drop policy if exists "Users delete their own profile pictures" on storage.objects;

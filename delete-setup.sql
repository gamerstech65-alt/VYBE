drop policy if exists "vybe delete own messages" on public.messages;
create policy "vybe delete own messages" on public.messages
for delete to authenticated using ((select auth.uid()) = sender_id);

drop policy if exists "vybe admin deletes posts" on public.posts;
create policy "vybe admin deletes posts" on public.posts
for delete to authenticated using (public.is_admin());

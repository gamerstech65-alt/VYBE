-- Admins (public.admins) can read private accounts' profiles, posts and comments.
-- Private messages are not included.
create policy "VYBE admins read all profiles" on public.profiles for select to authenticated using (public.is_admin());
create policy "VYBE admins read all posts" on public.posts for select to authenticated using (public.is_admin());
create policy "VYBE admins read all comments" on public.comments for select to authenticated using (public.is_admin());

-- To undo:
-- drop policy "VYBE admins read all profiles" on public.profiles;
-- drop policy "VYBE admins read all posts" on public.posts;
-- drop policy "VYBE admins read all comments" on public.comments;

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 500),
  bg smallint not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
alter table public.stories enable row level security;
revoke all on public.stories from anon, authenticated;
grant select, delete on public.stories to authenticated;
grant insert (content, bg) on public.stories to authenticated;

drop policy if exists "read stories" on public.stories;
create policy "read stories" on public.stories for select to authenticated using (
  user_id = (select auth.uid())
  or public.is_admin()
  or (expires_at > now() and (
    exists (select 1 from public.profiles p where p.id = stories.user_id and p.is_private is not true)
    or exists (select 1 from public.follows f
               where f.following_id = stories.user_id and f.follower_id = (select auth.uid()))
  ))
);
drop policy if exists "add own story" on public.stories;
create policy "add own story" on public.stories for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "delete story" on public.stories;
create policy "delete story" on public.stories for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

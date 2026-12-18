-- VYBE Story Views
-- Run once in Supabase SQL Editor.
create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
alter table public.story_views enable row level security;

drop policy if exists "VYBE viewers can record own story views" on public.story_views;
create policy "VYBE viewers can record own story views"
on public.story_views for insert to authenticated
with check (viewer_id = auth.uid() and exists (
  select 1 from public.stories s where s.id = story_id
  and s.user_id <> auth.uid() and s.expires_at > now()
));

drop policy if exists "VYBE viewers can refresh own story views" on public.story_views;
create policy "VYBE viewers can refresh own story views"
on public.story_views for update to authenticated
using (viewer_id = auth.uid()) with check (viewer_id = auth.uid());

drop policy if exists "VYBE story owners can see viewers" on public.story_views;
create policy "VYBE story owners can see viewers"
on public.story_views for select to authenticated
using (exists (select 1 from public.stories s where s.id = story_id and s.user_id = auth.uid()));

grant select, insert, update on public.story_views to authenticated;

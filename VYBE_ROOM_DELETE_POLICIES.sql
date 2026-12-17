-- VYBE: allow creators to delete only their own Community experiences and Watch Rooms.
-- Run this once in Supabase SQL Editor.

alter table public.link_experiences enable row level security;
alter table public.watch_rooms enable row level security;

drop policy if exists "Creators can delete their own LINK experiences" on public.link_experiences;
create policy "Creators can delete their own LINK experiences"
on public.link_experiences
for delete
to authenticated
using (auth.uid() = created_by);

drop policy if exists "Creators can delete their own Watch Rooms" on public.watch_rooms;
create policy "Creators can delete their own Watch Rooms"
on public.watch_rooms
for delete
to authenticated
using (auth.uid() = created_by);

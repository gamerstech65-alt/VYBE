-- VYBE GLOBAL ADMIN ACCESS
-- Grants global moderation permissions to the existing VYBE account @ashil.
-- Run this entire script once in Supabase SQL Editor.

do $$
begin
  if not exists (
    select 1 from public.profiles
    where lower(username) = 'ashil'
  ) then
    raise exception 'VYBE profile @ashil was not found. Check the exact username before running this script.';
  end if;
end $$;

insert into public.admins (user_id)
select p.id
from public.profiles p
where lower(p.username) = 'ashil'
  and not exists (
    select 1 from public.admins a where a.user_id = p.id
  );

-- Feed posts: admins can edit and delete any user's post.
drop policy if exists "VYBE admins can update any post" on public.posts;
create policy "VYBE admins can update any post"
on public.posts for update to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()))
with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "VYBE admins can delete any post" on public.posts;
create policy "VYBE admins can delete any post"
on public.posts for delete to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- Stories, Community experiences and Watch Rooms.
drop policy if exists "VYBE admins can delete any story" on public.stories;
create policy "VYBE admins can delete any story"
on public.stories for delete to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "VYBE admins can delete any LINK experience" on public.link_experiences;
create policy "VYBE admins can delete any LINK experience"
on public.link_experiences for delete to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "VYBE admins can delete any Watch Room" on public.watch_rooms;
create policy "VYBE admins can delete any Watch Room"
on public.watch_rooms for delete to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "VYBE admins can update any Watch Room" on public.watch_rooms;
create policy "VYBE admins can update any Watch Room"
on public.watch_rooms for update to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()))
with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- Community and Watch Room chat moderation.
drop policy if exists "VYBE admins can delete LINK messages" on public.link_messages;
create policy "VYBE admins can delete LINK messages"
on public.link_messages for delete to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "VYBE admins can delete Watch Room messages" on public.watch_room_messages;
create policy "VYBE admins can delete Watch Room messages"
on public.watch_room_messages for delete to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "VYBE admins can delete comments" on public.comments;
create policy "VYBE admins can delete comments"
on public.comments for delete to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));


-- Admins can inspect private Watch Rooms and their member/chat records.
drop policy if exists "VYBE admins can view all Watch Rooms" on public.watch_rooms;
create policy "VYBE admins can view all Watch Rooms"
on public.watch_rooms for select to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "VYBE admins can view all Watch Room messages" on public.watch_room_messages;
create policy "VYBE admins can view all Watch Room messages"
on public.watch_room_messages for select to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "VYBE admins can view all Watch Room members" on public.watch_room_members;
create policy "VYBE admins can view all Watch Room members"
on public.watch_room_members for select to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "VYBE admins can view all LINK messages" on public.link_messages;
create policy "VYBE admins can view all LINK messages"
on public.link_messages for select to authenticated
using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

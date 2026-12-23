-- Run once in the Supabase SQL Editor, together with the security-fixes app update.
begin;

-- 1. Nobody can add themselves to a room as moderator or owner.
drop policy if exists "users join public watch rooms" on public.watch_room_members;
create policy "users join public watch rooms" on public.watch_room_members
for insert to authenticated with check (
  user_id = auth.uid() and exists (
    select 1 from public.watch_rooms r where r.id = room_id and (
      (r.is_private = false and role = 'member')
      or (r.created_by = auth.uid() and role = 'owner')
    )
  )
);

-- 2. Only the video can be changed; moderators cannot take over a room.
revoke update on public.watch_rooms from anon, authenticated;
grant update (video_url) on public.watch_rooms to authenticated;

-- 3. Watch rooms accept YouTube links only (existing rows are not checked).
alter table public.watch_rooms drop constraint if exists watch_youtube_only;
alter table public.watch_rooms add constraint watch_youtube_only check (
  video_url ~ '^https://((www|m)\.)?(youtube\.com|youtu\.be)/'
) not valid;

-- 4. Anonymous chat: hide who wrote each message.
revoke select on public.link_messages from anon, authenticated;
grant select (id, experience_id, identity_label, content, created_at)
  on public.link_messages to authenticated;

-- 5. Calls: each user reads only their own inbox; the server stamps the sender.
drop policy if exists "vybe receive own calls" on realtime.messages;
create policy "vybe receive own calls" on realtime.messages
for select to authenticated
using (realtime.topic() = 'vybe-call-' || (select auth.uid())::text);

create or replace function public.vybe_call_signal(p_to uuid, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if octet_length(p_payload::text) > 20000 then raise exception 'Signal too large.'; end if;
  perform realtime.send(
    p_payload || jsonb_build_object('from', auth.uid(), 'to', p_to),
    'signal', 'vybe-call-' || p_to::text, true);
end $$;
revoke execute on function public.vybe_call_signal(uuid, jsonb) from public, anon;
grant execute on function public.vybe_call_signal(uuid, jsonb) to authenticated;

commit;

-- Check for people who may already have given themselves a role:
select r.title, m.user_id, m.role
from public.watch_room_members m join public.watch_rooms r on r.id = m.room_id
where m.role <> 'member' and m.user_id <> r.created_by;

-- VYBE stability hardening migration
-- Run this migration in the Supabase SQL Editor after reviewing it.
-- It preserves current room behaviour while limiting moderator updates to video changes.

create or replace function public.vybe_guard_watch_room_updates()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- Room ownership is immutable through ordinary room updates.
  if new.created_by is distinct from old.created_by then
    raise exception 'Watch Room ownership cannot be changed through this update.';
  end if;

  -- A moderator may change only the shared video URL. The room owner
  -- (created_by) retains the existing room-management permissions.
  if auth.uid() is distinct from old.created_by then
    if not exists (
      select 1
      from public.watch_room_members m
      where m.room_id = old.id
        and m.user_id = auth.uid()
        and m.role = 'moderator'
    ) then
      raise exception 'Only the room owner or an appointed moderator can update this room.';
    end if;

    if new.title is distinct from old.title
       or new.is_private is distinct from old.is_private
       or new.invite_code is distinct from old.invite_code
       or new.created_at is distinct from old.created_at then
      raise exception 'Moderators can update only the Watch Room video.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists vybe_watch_room_update_guard on public.watch_rooms;
create trigger vybe_watch_room_update_guard
before update on public.watch_rooms
for each row execute function public.vybe_guard_watch_room_updates();

-- Security-definer RPCs should not inherit EXECUTE access for PUBLIC/anon.
revoke all on function public.vybe_join_watch_room(uuid, text) from public, anon;
revoke all on function public.vybe_join_watch_room_by_code(text) from public, anon;
revoke all on function public.vybe_set_watch_moderator(uuid, uuid, boolean) from public, anon;
revoke all on function public.vybe_is_watch_member(uuid) from public, anon;
revoke all on function public.vybe_is_watch_moderator(uuid) from public, anon;

grant execute on function public.vybe_join_watch_room(uuid, text) to authenticated;
grant execute on function public.vybe_join_watch_room_by_code(text) to authenticated;
grant execute on function public.vybe_set_watch_moderator(uuid, uuid, boolean) to authenticated;
grant execute on function public.vybe_is_watch_member(uuid) to authenticated;
grant execute on function public.vybe_is_watch_moderator(uuid) to authenticated;

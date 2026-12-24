-- Run once in the Supabase SQL Editor, after VYBE_SECURITY_FIXES.sql and VYBE_FOLLOW_REQUESTS.sql.
begin;
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dm_from text not null default 'everyone' check (dm_from in ('everyone','following'))
);
alter table public.user_settings add column if not exists prefs jsonb not null default '{}'
  check (jsonb_typeof(prefs) = 'object' and octet_length(prefs::text) < 4000);
alter table public.user_settings add column if not exists updated_at timestamptz not null default now();
alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon, authenticated;
grant select, insert, update on public.user_settings to authenticated;
drop policy if exists "own settings" on public.user_settings;
create policy "own settings" on public.user_settings for all to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;
grant select, insert, delete on public.blocks to authenticated;
drop policy if exists "own blocks" on public.blocks;
create policy "own blocks" on public.blocks for all to authenticated
using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- Is there a block in either direction between me and this person?
create or replace function public.vybe_is_blocked(p_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks
    where (blocker_id = auth.uid() and blocked_id = p_other)
       or (blocker_id = p_other and blocked_id = auth.uid()));
$$;

create or replace function public.vybe_can_contact(p_to uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not public.vybe_is_blocked(p_to) and (
    coalesce((select dm_from from public.user_settings where user_id = p_to), 'everyone') = 'everyone'
    or exists (select 1 from public.follows where follower_id = p_to and following_id = auth.uid())
    or exists (select 1 from public.messages where sender_id = p_to and receiver_id = auth.uid()));
$$;
revoke execute on function public.vybe_is_blocked(uuid), public.vybe_can_contact(uuid) from public, anon;
grant execute on function public.vybe_is_blocked(uuid), public.vybe_can_contact(uuid) to authenticated;

drop policy if exists "respect blocks and message settings" on public.messages;
create policy "respect blocks and message settings" on public.messages
as restrictive for insert to authenticated with check (public.vybe_can_contact(receiver_id));

drop policy if exists "no follow when blocked" on public.follows;
create policy "no follow when blocked" on public.follows
as restrictive for insert to authenticated with check (not public.vybe_is_blocked(following_id));
drop policy if exists "no request when blocked" on public.follow_requests;
create policy "no request when blocked" on public.follow_requests
as restrictive for insert to authenticated with check (not public.vybe_is_blocked(target_id));

create or replace function public.vybe_after_block()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows where (follower_id = new.blocker_id and following_id = new.blocked_id)
    or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from public.follow_requests where (requester_id = new.blocker_id and target_id = new.blocked_id)
    or (requester_id = new.blocked_id and target_id = new.blocker_id);
  return new;
end $$;
drop trigger if exists vybe_after_block on public.blocks;
create trigger vybe_after_block after insert on public.blocks
for each row execute function public.vybe_after_block();

-- Calls follow the same rules: blocks stop every signal, the setting stops new calls.
create or replace function public.vybe_call_signal(p_to uuid, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if octet_length(p_payload::text) > 20000 then raise exception 'Signal too large.'; end if;
  if public.vybe_is_blocked(p_to) or (p_payload->>'type' = 'offer' and not public.vybe_can_contact(p_to)) then
    raise exception 'You cannot call this user.';
  end if;
  perform realtime.send(
    p_payload || jsonb_build_object('from', auth.uid(), 'to', p_to),
    'signal', 'vybe-call-' || p_to::text, true);
end $$;
commit;

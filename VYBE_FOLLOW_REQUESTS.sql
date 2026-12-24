-- Run once in the Supabase SQL Editor before using private accounts.
begin;
create table if not exists public.follow_requests (
  requester_id uuid not null references auth.users(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (requester_id, target_id),
  check (requester_id <> target_id)
);
alter table public.follow_requests enable row level security;
revoke all on public.follow_requests from anon, authenticated;
grant select, insert, delete on public.follow_requests to authenticated;

drop policy if exists "see own follow requests" on public.follow_requests;
create policy "see own follow requests" on public.follow_requests for select to authenticated
using (auth.uid() in (requester_id, target_id));
drop policy if exists "request private account" on public.follow_requests;
create policy "request private account" on public.follow_requests for insert to authenticated
with check (requester_id = auth.uid() and exists (
  select 1 from public.profiles p where p.id = target_id and p.is_private));
drop policy if exists "cancel own follow request" on public.follow_requests;
create policy "cancel own follow request" on public.follow_requests for delete to authenticated
using (requester_id = auth.uid());

create or replace function public.vybe_answer_follow_request(p_requester uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follow_requests where requester_id = p_requester and target_id = auth.uid();
  if not found then raise exception 'Request not found.'; end if;
  if p_accept then
    insert into public.follows (follower_id, following_id)
    select p_requester, auth.uid() where not exists (
      select 1 from public.follows where follower_id = p_requester and following_id = auth.uid());
  end if;
end $$;
revoke execute on function public.vybe_answer_follow_request(uuid, boolean) from public, anon;
grant execute on function public.vybe_answer_follow_request(uuid, boolean) to authenticated;

-- Private accounts can only gain followers through an approved request.
drop policy if exists "Users can follow others" on public.follows;
drop policy if exists "VYBE follows insert" on public.follows;
create policy "VYBE follows insert" on public.follows for insert to authenticated with check (
  auth.uid() = follower_id and follower_id <> following_id and exists (
    select 1 from public.profiles p where p.id = following_id and coalesce(p.is_private, false) = false));
commit;

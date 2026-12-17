-- Admins, blue ticks and message reports for Vybe
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
drop policy if exists "see own admin row" on public.admins;
create policy "see own admin row" on public.admins for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create table if not exists public.verified_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.verified_users enable row level security;
revoke all on public.verified_users from anon, authenticated;
grant select, insert, delete on public.verified_users to authenticated;
drop policy if exists "read ticks" on public.verified_users;
create policy "read ticks" on public.verified_users for select to authenticated using (true);
drop policy if exists "admin gives ticks" on public.verified_users;
create policy "admin gives ticks" on public.verified_users for insert to authenticated
  with check (public.is_admin());
drop policy if exists "admin removes ticks" on public.verified_users;
create policy "admin removes ticks" on public.verified_users for delete to authenticated
  using (public.is_admin());

create table if not exists public.message_reports (
  message_id text primary key,
  sender_id uuid not null,
  content text not null,
  created_at timestamptz not null default now()
);
alter table public.message_reports enable row level security;
revoke all on public.message_reports from anon, authenticated;
grant select, delete on public.message_reports to authenticated;
drop policy if exists "admin reads reports" on public.message_reports;
create policy "admin reads reports" on public.message_reports for select to authenticated
  using (public.is_admin());
drop policy if exists "admin clears reports" on public.message_reports;
create policy "admin clears reports" on public.message_reports for delete to authenticated
  using (public.is_admin());

create or replace function public.report_message(mid text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.message_reports (message_id, sender_id, content)
  select m.id::text, m.sender_id, m.content from public.messages m
  where m.id::text = mid and m.receiver_id = auth.uid()
  on conflict (message_id) do update set content = excluded.content;
  if not found then raise exception 'You can only report messages sent to you'; end if;
end $$;
revoke execute on function public.report_message(text) from public, anon;
grant execute on function public.report_message(text) to authenticated;

create or replace function public.admin_remove_message(mid text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if not exists (select 1 from public.message_reports where message_id = mid) then
    raise exception 'Only reported messages can be removed'; end if;
  delete from public.messages where id::text = mid;
  delete from public.message_reports where message_id = mid;
end $$;
revoke execute on function public.admin_remove_message(text) from public, anon;
grant execute on function public.admin_remove_message(text) to authenticated;

insert into public.admins (user_id)
select id from public.profiles where lower(username) = 'ashil'
on conflict do nothing;
insert into public.verified_users (user_id)
select user_id from public.admins on conflict do nothing;

select p.username as admin_account from public.admins a
join public.profiles p on p.id = a.user_id;

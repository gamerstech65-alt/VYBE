-- Daily limits for VYBE AI. Stores only a request count per user per day, never messages.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  n integer not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

create or replace function public.vybe_ai_take()
returns boolean language plpgsql security definer set search_path = public
as $$
declare mine integer;
begin
  if auth.uid() is null then return false; end if;
  -- 250 requests a day across the app keeps usage small.
  if (select coalesce(sum(n), 0) from public.ai_usage where day = current_date) >= 250 then return false; end if;
  insert into public.ai_usage as u (user_id, day, n) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set n = u.n + 1 where u.n < 30
  returning n into mine;
  return mine is not null;
end;
$$;
revoke execute on function public.vybe_ai_take() from public, anon;
grant execute on function public.vybe_ai_take() to authenticated;

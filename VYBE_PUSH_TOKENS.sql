-- VYBE Android push notification device tokens
create table if not exists public.device_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null default 'android',
  updated_at timestamptz not null default now()
);
alter table public.device_tokens enable row level security;
drop policy if exists "Users can read their own device tokens" on public.device_tokens;
create policy "Users can read their own device tokens" on public.device_tokens for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can register their own device tokens" on public.device_tokens;
create policy "Users can register their own device tokens" on public.device_tokens for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can update their own device tokens" on public.device_tokens;
create policy "Users can update their own device tokens" on public.device_tokens for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own device tokens" on public.device_tokens;
create policy "Users can delete their own device tokens" on public.device_tokens for delete to authenticated using (auth.uid() = user_id);

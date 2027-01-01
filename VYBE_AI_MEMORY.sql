-- VYBE AI memory: short notes a user chose to save. Only they can see or delete them.
create table if not exists public.ai_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  note text not null check (char_length(note) between 3 and 200),
  created_at timestamptz not null default now()
);
alter table public.ai_memory enable row level security;
revoke all on public.ai_memory from anon, authenticated;
grant select, insert, delete on public.ai_memory to authenticated;
create policy "own ai memory" on public.ai_memory for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

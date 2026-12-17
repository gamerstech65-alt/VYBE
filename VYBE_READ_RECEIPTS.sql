-- VYBE message read receipts (Seen)
-- Run once in Supabase SQL Editor.

alter table public.messages
  add column if not exists read_at timestamptz;

create or replace function public.mark_vybe_messages_seen(p_sender_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.messages
     set read_at = now()
   where sender_id = p_sender_id
     and receiver_id = auth.uid()
     and read_at is null;
end;
$$;

revoke all on function public.mark_vybe_messages_seen(uuid) from public;
grant execute on function public.mark_vybe_messages_seen(uuid) to authenticated;

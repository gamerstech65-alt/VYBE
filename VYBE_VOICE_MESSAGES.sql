-- Run once in Supabase SQL Editor to enable VYBE voice messages.
alter table public.messages
  add column if not exists audio text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-voice',
  'chat-voice',
  false,
  2097152,
  array['audio/webm', 'audio/mp4']
)
on conflict (id) do update
set public = false,
    file_size_limit = 2097152,
    allowed_mime_types = array['audio/webm', 'audio/mp4'];

drop policy if exists "VYBE voice upload own folder" on storage.objects;
create policy "VYBE voice upload own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'chat-voice'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "VYBE voice read conversation audio" on storage.objects;
create policy "VYBE voice read conversation audio"
on storage.objects for select to authenticated
using (
  bucket_id = 'chat-voice'
  and exists (
    select 1
    from public.messages m
    where m.audio = storage.objects.name
      and (m.sender_id = auth.uid() or m.receiver_id = auth.uid())
  )
);

drop policy if exists "VYBE voice delete own folder" on storage.objects;
create policy "VYBE voice delete own folder"
on storage.objects for delete to authenticated
using (
  bucket_id = 'chat-voice'
  and (storage.foldername(name))[1] = auth.uid()::text
);

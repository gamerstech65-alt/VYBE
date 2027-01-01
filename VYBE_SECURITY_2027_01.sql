-- Security hardening, January 2027. Applied to the live project.
-- 1. A voice note or chat photo must sit in the sender's own folder, so nobody can attach (and so read) another person's file.
alter table public.messages
  add constraint messages_audio_own_folder check (audio is null or split_part(audio,'/',1) = sender_id::text),
  add constraint messages_image_own_folder check (image is null or split_part(image,'/',1) = sender_id::text);
-- 2. Remove table rights the app never uses.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke insert, update, delete on all tables in schema public from anon;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
alter default privileges in schema public revoke insert, update, delete on tables from anon;
-- 3. A notification's owner can only mark it read.
revoke update on public.notifications from authenticated;
grant update (is_read) on public.notifications to authenticated;

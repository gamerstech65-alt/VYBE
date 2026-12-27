-- Video stories and highlights. Applied to VYBE PHASE 1 on 2026-12-27 (migration story_video_and_highlights). Additive.
alter table public.stories add column if not exists video text, add column if not exists highlight text;
alter table public.stories
  add constraint stories_video_own_folder check (video is null or (split_part(video,'/',1) = user_id::text and image is null)),
  add constraint stories_highlight_check check (highlight is null or char_length(btrim(highlight)) between 1 and 30);
create index if not exists stories_highlight_idx on public.stories (user_id, created_at) where highlight is not null;
alter policy "read stories" on public.stories using (
  user_id = (select auth.uid()) or public.is_admin()
  or ((expires_at > now() or highlight is not null) and (
    exists (select 1 from public.profiles p where p.id = stories.user_id and p.is_private is not true)
    or exists (select 1 from public.follows f where f.following_id = stories.user_id and f.follower_id = (select auth.uid())))));
revoke update on public.stories from anon, authenticated;
grant update (highlight) on public.stories to authenticated;
create policy "set own highlight" on public.stories for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('story-videos','story-videos',false,31457280,array['video/mp4','video/webm','video/quicktime']) on conflict (id) do nothing;
create policy "vybe story video upload" on storage.objects for insert to authenticated
  with check (bucket_id='story-videos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "vybe story video read" on storage.objects for select to authenticated using (bucket_id='story-videos' and (
  (storage.foldername(name))[1] = (select auth.uid())::text or exists (select 1 from public.stories s where s.video = objects.name)));
create policy "vybe story video delete" on storage.objects for delete to authenticated
  using (bucket_id='story-videos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));

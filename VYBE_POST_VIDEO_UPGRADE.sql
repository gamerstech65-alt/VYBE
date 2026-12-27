-- Video in posts. Applied to VYBE PHASE 1 on 2026-12-27 (migration post_videos). Additive.
alter table public.posts add column if not exists video text;
alter table public.posts add constraint posts_video_own_folder check (video is null or split_part(video,'/',1) = user_id::text);
create index if not exists posts_video_idx on public.posts (video) where video is not null;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('post-videos','post-videos',false,31457280,array['video/mp4','video/webm','video/quicktime']) on conflict (id) do nothing;
create policy "vybe post video upload" on storage.objects for insert to authenticated
  with check (bucket_id='post-videos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "vybe post video read" on storage.objects for select to authenticated using (bucket_id='post-videos' and (
  (storage.foldername(name))[1] = (select auth.uid())::text or exists (select 1 from public.posts p where p.video = objects.name)));
create policy "vybe post video delete" on storage.objects for delete to authenticated
  using (bucket_id='post-videos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));

-- Story photos, text styling and "Followers only". Applied to VYBE PHASE 1 on 2026-12-26. Additive only.
alter table public.stories
  add column if not exists image text,
  add column if not exists audience text not null default 'everyone',
  add column if not exists style jsonb not null default '{}'::jsonb;
alter table public.stories
  add constraint stories_audience_check check (audience in ('everyone','followers')),
  add constraint stories_image_own_folder check (image is null or split_part(image,'/',1) = user_id::text),
  add constraint stories_style_check check (jsonb_typeof(style)='object' and octet_length(style::text) < 600);
create policy "story audience" on public.stories as restrictive for select to authenticated using (
  audience = 'everyone' or user_id = (select auth.uid()) or public.is_admin()
  or exists (select 1 from public.follows f where f.following_id = stories.user_id and f.follower_id = (select auth.uid())));
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('story-photos','story-photos',false,5242880,array['image/jpeg']) on conflict (id) do nothing;
create policy "vybe story photo upload" on storage.objects for insert to authenticated
  with check (bucket_id='story-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "vybe story photo read" on storage.objects for select to authenticated using (bucket_id='story-photos' and (
  (storage.foldername(name))[1] = (select auth.uid())::text or exists (select 1 from public.stories s where s.image = objects.name)));
create policy "vybe story photo delete" on storage.objects for delete to authenticated
  using (bucket_id='story-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));

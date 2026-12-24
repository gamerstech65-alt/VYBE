-- Applied to Supabase project xttznlhgwlbaipybrwry on 2026-12-24.
GRANT UPDATE (experience_id, user_id, identity_mode)
ON public.link_participants TO authenticated;
DROP POLICY IF EXISTS "users update own link identity" ON public.link_participants;
CREATE POLICY "users update own link identity"
ON public.link_participants FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.link_experiences e
    WHERE e.id = link_participants.experience_id AND e.is_active = true
  )
);

DROP POLICY IF EXISTS "owners and moderators control watch rooms" ON public.watch_rooms;
DROP POLICY IF EXISTS "VYBE admins can update any Watch Room" ON public.watch_rooms;
REVOKE UPDATE ON public.watch_rooms FROM anon, authenticated;
GRANT UPDATE (video_url) ON public.watch_rooms TO authenticated;
CREATE POLICY "owners and moderators update watch playback"
ON public.watch_rooms FOR UPDATE TO authenticated
USING (created_by = (SELECT auth.uid()) OR public.vybe_is_watch_moderator(id))
WITH CHECK (created_by = (SELECT auth.uid()) OR public.vybe_is_watch_moderator(id));

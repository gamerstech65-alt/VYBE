-- Applied to Supabase project xttznlhgwlbaipybrwry on 2026-12-24.
DROP POLICY IF EXISTS "owners and moderators update watch playback" ON public.watch_rooms;
CREATE POLICY "owners moderators and admins update watch playback"
ON public.watch_rooms FOR UPDATE TO authenticated
USING (
  created_by = (SELECT auth.uid())
  OR public.vybe_is_watch_moderator(id)
  OR public.is_admin()
)
WITH CHECK (
  created_by = (SELECT auth.uid())
  OR public.vybe_is_watch_moderator(id)
  OR public.is_admin()
);

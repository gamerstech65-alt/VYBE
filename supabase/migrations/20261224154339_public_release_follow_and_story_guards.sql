-- Applied to Supabase project xttznlhgwlbaipybrwry on 2026-12-24.
DROP POLICY IF EXISTS "VYBE follows insert" ON public.follows;
DROP POLICY IF EXISTS "no follow when blocked" ON public.follows;
CREATE POLICY "VYBE follows insert authorized"
ON public.follows FOR INSERT TO authenticated
WITH CHECK (
  follower_id = (SELECT auth.uid())
  AND follower_id <> following_id
  AND NOT public.vybe_is_blocked(following_id)
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = follows.following_id
      AND COALESCE(p.is_private, false) = false
  )
);

DROP POLICY IF EXISTS "add own story" ON public.stories;
CREATE POLICY "add own valid story"
ON public.stories FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND length(trim(content)) BETWEEN 1 AND 500
  AND bg BETWEEN 0 AND 4
  AND expires_at > now()
  AND expires_at <= created_at + interval '24 hours'
  AND created_at <= now() + interval '2 minutes'
);

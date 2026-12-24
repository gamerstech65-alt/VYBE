-- Applied to Supabase project xttznlhgwlbaipybrwry on 2026-12-24.
-- Removes permissive profile visibility, makes comment visibility follow parent
-- post privacy, tightens follow requests, restricts LINK participant updates,
-- and removes public API access to the unused legacy password table.

DROP POLICY IF EXISTS "vybe read profiles" ON public.profiles;

DROP POLICY IF EXISTS "VYBE comments read" ON public.comments;
CREATE POLICY "VYBE comments read visible posts"
ON public.comments
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.posts p
    JOIN public.profiles owner_profile ON owner_profile.id = p.user_id
    WHERE p.id = comments.post_id
      AND (
        p.user_id = (SELECT auth.uid())
        OR COALESCE(owner_profile.is_private, false) = false
        OR EXISTS (
          SELECT 1 FROM public.follows f
          WHERE f.follower_id = (SELECT auth.uid())
            AND f.following_id = p.user_id
        )
      )
  )
);

DROP POLICY IF EXISTS "no request when blocked" ON public.follow_requests;
DROP POLICY IF EXISTS "request private account" ON public.follow_requests;
CREATE POLICY "request private account"
ON public.follow_requests
FOR INSERT
TO authenticated
WITH CHECK (
  requester_id = (SELECT auth.uid())
  AND target_id <> (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = follow_requests.target_id
      AND COALESCE(p.is_private, false) = true
  )
  AND NOT public.vybe_is_blocked(target_id)
);

REVOKE UPDATE ON TABLE public.link_participants FROM anon, authenticated;
GRANT UPDATE (identity_mode) ON TABLE public.link_participants TO authenticated;

REVOKE ALL ON TABLE public.user_accounts FROM PUBLIC, anon, authenticated;

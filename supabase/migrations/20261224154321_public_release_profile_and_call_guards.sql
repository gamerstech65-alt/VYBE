-- Applied to Supabase project xttznlhgwlbaipybrwry on 2026-12-24.
-- Profiles are visible only when public, owned, or followed.
DROP POLICY IF EXISTS "Authenticated users can view profiles" ON public.profiles;
CREATE POLICY "Authenticated users can view permitted profiles"
ON public.profiles FOR SELECT TO authenticated
USING (
  COALESCE(is_private, false) = false
  OR id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.follows f
    WHERE f.follower_id = (SELECT auth.uid())
      AND f.following_id = profiles.id
  )
);

-- Comment creation follows parent post visibility.
DROP POLICY IF EXISTS "VYBE comments insert" ON public.comments;
CREATE POLICY "VYBE comments insert visible posts"
ON public.comments FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND length(trim(content)) > 0
  AND EXISTS (
    SELECT 1 FROM public.posts p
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

-- Restrict call signaling to authenticated, non-blocked contact relationships.
CREATE OR REPLACE FUNCTION public.vybe_call_signal(p_to uuid, p_payload jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please log in first.'; END IF;
  IF p_to IS NULL OR p_to = auth.uid() THEN RAISE EXCEPTION 'Invalid call recipient.'; END IF;
  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object'
     OR octet_length(p_payload::text) > 20000 THEN
    RAISE EXCEPTION 'Invalid or oversized call signal.';
  END IF;
  IF public.vybe_is_blocked(p_to) OR NOT public.vybe_can_contact(p_to) THEN
    RAISE EXCEPTION 'You cannot call this user.';
  END IF;
  IF COALESCE(p_payload->>'type','') NOT IN ('offer','answer','ice-candidate','hangup','reject') THEN
    RAISE EXCEPTION 'Unsupported call signal.';
  END IF;
  PERFORM realtime.send(
    p_payload || jsonb_build_object('from', auth.uid(), 'to', p_to),
    'signal', 'vybe-call-' || p_to::text, true
  );
END;
$function$;

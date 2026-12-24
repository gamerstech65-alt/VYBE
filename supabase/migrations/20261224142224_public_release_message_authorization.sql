-- Applied to Supabase project xttznlhgwlbaipybrwry on 2026-12-24.
-- PostgreSQL ORs permissive policies. The former separate contact-settings
-- policy therefore did not enforce a gate while other INSERT policies allowed
-- the same row. Consolidate sender, recipient, content and contact checks.

DROP POLICY IF EXISTS "Users can send messages" ON public.messages;
DROP POLICY IF EXISTS "VYBE messages insert" ON public.messages;
DROP POLICY IF EXISTS "respect blocks and message settings" ON public.messages;

CREATE POLICY "VYBE messages insert with contact authorization"
ON public.messages
FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = (SELECT auth.uid())
  AND receiver_id <> (SELECT auth.uid())
  AND length(trim(content)) > 0
  AND public.vybe_can_contact(receiver_id)
);

-- Retain only the message-participant-aware private voice read policy.
DROP POLICY IF EXISTS "vybe hear voice" ON storage.objects;

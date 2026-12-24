# VYBE Public Release Security Gate

Status: **NOT CLEARED FOR PUBLIC LAUNCH** (2026-12-24)

## Applied to Supabase

- Removed a permissive profile SELECT policy that overrode private profile visibility.
- Comment SELECT now follows parent post visibility: owner, public profile, or approved follower.
- Follow requests are restricted to private accounts, self-follow is rejected, and blocks are respected.
- LINK participants can update only `identity_mode`, not membership identifiers.
- The unused, empty legacy `user_accounts` table has all access revoked from PUBLIC, anon and authenticated roles. It contains a legacy password_hash column and must not be used for authentication.
- Message INSERT policies were consolidated because permissive policies are OR-combined. Sender identity, recipient, non-empty content, block and DM privacy checks now run in one policy.
- Removed a folder-only voice read policy; the retained policy requires a matching message and conversation participation.
- Voice and chat-photo buckets are private. Profile `photos` bucket remains public and requires a product decision before launch.

## Remaining launch blockers

1. Enable Supabase Auth leaked-password protection in Dashboard > Authentication > Security and verify email confirmation, password policy, redirect URLs and rate limits.
2. Review all SECURITY DEFINER functions and retain only the minimum authenticated EXECUTE grants. Current Supabase Security Advisor reports 13 callable SECURITY DEFINER routines. They have been inspected for authentication/ownership checks but require dedicated negative tests before launch.
3. Verify the `photos` public bucket contains only content intentionally public; move private media to a private bucket with participant/owner RLS.
4. Run two-account and anonymous-role negative tests for profiles, private posts/comments, stories, DMs, call signalling, LINK identity, private Watch Rooms, notifications and storage.
5. Confirm account deletion/export flows, retention policy, reporting/blocking flows, privacy policy, terms, community guidelines, age rules, contact/support details and moderation escalation.
6. Add abuse controls: signup/login throttling, follow/message/story/post rate limits, spam detection, report queues, and incident response.
7. Run dependency/SAST/DAST scans and browser/mobile permission tests; validate production HTTPS, CSP, security headers, CORS, backups and restore.
8. Deploy only after review, staging tests and rollback rehearsal. No production deployment or Android release is confirmed by this checklist.

## Key handling

Only a Supabase publishable key may be embedded in public clients. Never commit or ship service-role/secret keys. Rotate any secret key that has been exposed. Keep OAuth/provider secrets and AI credentials server-side.

## Important limitation

A green database lint or passing CI does not certify the application as secure, legally compliant, or ready for public release. Obtain an independent security review before handling real public users at scale.

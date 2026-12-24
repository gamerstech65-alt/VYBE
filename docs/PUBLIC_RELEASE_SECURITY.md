# VYBE Public Release Security Gate

Status: **NOT CLEARED FOR PUBLIC LAUNCH** (2026-12-24)

## Applied to Supabase production project

- Removed a permissive profile SELECT policy that overrode private-profile visibility. Profiles are now visible to authenticated users when public, owned by the caller, or followed by the caller.
- Comment SELECT and INSERT now follow the parent post's visibility.
- Follow-request creation is limited to private accounts, rejects self-follow, and respects blocks.
- Follow INSERT policies were consolidated into one authorization policy. This closes an OR-combination bypass where a separate block-check policy did not enforce blocking.
- Story INSERT is limited to the authenticated owner, 1–500 characters, supported background values, and a maximum 24-hour expiry.
- LINK participant updates preserve the authenticated user identity and require an active experience; the client-required upsert columns are explicitly granted.
- Watch Room updates are limited to the `video_url` column and owners, moderators or admins. Membership role updates are restricted to the owner-checked moderator RPC.
- The unused, empty legacy `user_accounts` table has all access revoked from PUBLIC, anon and authenticated roles. It contains a legacy `password_hash` column and must not be used for authentication.
- Message INSERT policies were consolidated because PostgreSQL permissive policies are OR-combined. Sender identity, recipient, non-empty content, block and DM privacy checks now run in one policy.
- Removed a folder-only voice read policy; the retained policy requires a matching message and conversation participation.
- Call signalling now requires an authenticated, non-self recipient who is contactable and not blocked, validates payload shape/size and accepted signal types.
- Voice and chat-photo buckets are private. Profile `photos` bucket remains public and requires an explicit decision about whether all stored objects are intended for public access.

## Remaining launch blockers

1. Enable Supabase Auth leaked-password protection in Dashboard > Authentication > Security. This setting could not be changed through the available project API. Verify email confirmation, password policy, redirect URLs, CAPTCHA/rate limits and recovery flows.
2. Supabase Security Advisor still reports 13 callable SECURITY DEFINER functions. They were inspected for caller/ownership checks, but need automated negative tests and an independent review; do not remove helper execution grants blindly because RLS policies depend on some helpers.
3. Verify every object in the public `photos` bucket is intended for public access; migrate private media to a private bucket with owner/participant policies.
4. Run two-account and anonymous-role negative tests for profiles, private posts/comments, stories, DMs, call signalling, LINK identity, private Watch Rooms, notifications and storage. SQL policy definitions have been reviewed, but this is not a substitute for authenticated integration tests.
5. Confirm account deletion/export flows, data retention and backup deletion, reporting/blocking flows, privacy policy, terms, community guidelines, age rules, contact/support details and moderation escalation. Do not publish placeholder legal claims.
6. Add and test abuse controls: signup/login throttling, follow/message/story/post rate limits, spam detection, report queues, moderator audit trail and incident response.
7. Run dependency/SAST/DAST scans and browser/mobile permission tests; validate production HTTPS, CSP, security headers, CORS, backups and restore.
8. Deploy only after review, staging tests and rollback rehearsal. No production website deployment or Android release is confirmed by this checklist.

## Key handling

Only a Supabase publishable key may be embedded in public clients. Never commit or ship service-role/secret keys. Rotate any secret key that has been exposed. Keep OAuth/provider secrets and AI credentials server-side.

## Important limitation

A green database lint or passing CI does not certify the application as secure, legally compliant, or ready for public release. Obtain an independent security review before handling public users at scale.

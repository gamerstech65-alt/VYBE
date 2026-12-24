# VYBE Stability Release 1.0 — Verification Plan

This checklist is the release gate for the website and Android WebView app. A green static check is not a substitute for live Supabase or device testing.

## Automated checks

- [x] JavaScript module syntax checks pass.
- [x] Inline module syntax checks pass for `index.html` and `preview/index.html`.
- [x] YouTube URL parser tests pass, including malicious-host and non-HTTPS cases.
- [x] GitHub Actions stability workflow passes on the stabilization pull request.

Run locally:

```sh
npm test
npm run check
```

## Supabase staging checks

Run `VYBE_STABILITY_HARDENING.sql` in the Supabase SQL Editor after confirming the existing LINK/WATCH migration has already been applied. Apply and verify this on a staging project first.

- [ ] Confirm RLS is enabled on all LINK/WATCH tables.
- [ ] Confirm anonymous users cannot execute room RPCs.
- [ ] Confirm a signed-in user can join a public Watch Room.
- [ ] Confirm a private Watch Room requires the correct invite code.
- [ ] Confirm non-members cannot read private room details or chat.
- [ ] Confirm only the room owner can appoint or remove moderators.
- [ ] Confirm moderators can change the video URL but cannot change room title, visibility, invite code, or ownership.
- [ ] Confirm LINK anonymous identity labels are assigned server-side.
- [ ] Confirm users cannot insert messages as another user.
- [ ] Confirm existing users, posts, follows, messages, and notifications continue to work.

## Website regression checks

- [ ] Verify Light, Dark, and System theme selections persist after refresh and sync across signed-in devices.
- [ ] Verify Reduce animations persists and disables non-essential transitions.
- [ ] Verify browser Back/Forward restores the previously selected VYBE view and direct links open the right view.
- [ ] Verify Settings and VYBE Corner are reachable from desktop sidebar and mobile navigation.
- [ ] Verify direct-message privacy changes are saved in user_settings and enforced by vybe_can_contact.
- [ ] Create, view, delete, and expire a text story; verify realtime updates on a second account.
- [ ] Record and send a voice note; verify signed playback for both conversation participants and no access for other users.
- [ ] Switch accounts while a chat or voice recording is active; verify old account data and realtime subscriptions are cleared.

- [ ] Register, log in, refresh, log out, and log in again.
- [ ] Switch between two accounts; ensure the previous account's inbox, notifications, and room chat are cleared.
- [ ] Open Home, Explore, Profile, Messages, Notifications, LINK, and WATCH.
- [ ] Create a post, like it, comment, follow/unfollow, and open a profile.
- [ ] Send and receive messages in two separate accounts.
- [ ] Open/close LINK and WATCH repeatedly; verify no duplicate realtime events.
- [ ] Test slow network, offline/online recovery, and browser refresh.
- [ ] Test mobile, tablet, and desktop layouts in current Chrome, Firefox, Edge, and Safari.

## Android regression checks

- [ ] Install the candidate APK and verify the correct production website URL is loaded.
- [ ] Test login, logout, account switching, and app relaunch.
- [ ] Test Android back navigation from every major view and modal.
- [ ] Test keyboard resize and message composer visibility.
- [ ] Test microphone, camera, media, and notification permissions for features that are present.
- [ ] Test app background/resume during chat and Watch Room playback.
- [ ] Test poor connectivity and recover without a blank or permanently loading screen.
- [ ] Check Android logs for WebView crashes and JavaScript errors.

## Release criteria

Do not merge or label the app stable until automated checks pass, the Supabase migration is verified on staging, core feature regression tests pass on the website, and the Android candidate passes device testing. Build a fresh APK only from the approved release commit.

## Next 10-task implementation pass — current status

The current code pass adds account-synced Light/Dark/System and reduced-motion preferences using the existing user_settings table; a direct-message privacy selector using user_settings.dm_from; a VYBE Corner hub for LINK and WATCH; text stories with create/view/delete and realtime refresh; voice-note recording, private chat-voice uploads, and signed playback using the existing messages.audio field and Storage policies; account-switch cleanup; and browser history-aware view navigation. Existing profile UI and the prior session guards are retained.

Still release-gated: full AI assistant integration (no configured AI service or approved API key is present in this repository), real browser/device permission tests for voice notes, cross-account RLS tests for Stories and voice audio, production website deployment verification, and Android WebView regression/build validation. Do not claim those checks pass based on static CI alone. Do not claim these features are shipped until their checks pass.

# VYBE Stability Release 1.0 — Verification Plan

This checklist is the release gate for the website and Android WebView app. A green static check is not a substitute for live Supabase or device testing.

## Automated checks

- [ ] JavaScript module syntax checks pass.
- [ ] Inline module syntax checks pass for `index.html` and `preview/index.html`.
- [ ] YouTube URL parser tests pass, including malicious-host and non-HTTPS cases.
- [ ] GitHub Actions stability workflow passes on the stabilization pull request.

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

# DMA 26 Chat

DMA 26 Chat is a browser-based messaging platform built with Supabase.

## Current features

- Account registration, login and password recovery
- Public nicknames, profile details and profile-picture upload
- Search registered members and start direct conversations
- Text messages, media/document attachments and recorded voice notes
- Live presence, typing indicators and read receipts
- Starred and pinned conversations
- Group creation, member management, administrator promotion and group deletion
- Status updates with media, 24-hour feed visibility, view counts and author deletion
- Live message notifications
- Saved privacy preferences, direct-message restrictions and user blocking
- One-to-one voice and video calling over WebRTC

## Supabase setup

See [SUPABASE_SETUP.md](SUPABASE_SETUP.md). The latest SQL migration is:

`supabase/migrations/20261221_status_notifications.sql`

Run the complete migration in the Supabase SQL Editor. It is repeatable and includes the additional group-administration and blocking functions.

## Known limitations

- Browser-closed push notifications, group calls and end-to-end encryption are not implemented.
- Reliable calling on restrictive networks may require TURN credentials.
- Profile-picture visibility and the “My contacts” messaging option are stored but not fully enforced.
- Expired status rows and media are hidden from the feed but are not yet physically purged.
- Changes have not yet been live-tested against the production Supabase project.

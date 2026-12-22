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
- Status updates with media, 24-hour feed visibility, scheduled expired-status and media cleanup (when Netlify secrets are configured), view counts and author deletion
- Live message notifications
- Saved privacy preferences, contact-aware direct-message restrictions, private profile-photo access, user blocking, report submission with role-protected in-app moderation, and verified account deletion
- One-to-one voice and video calling over WebRTC, with incoming-call alerts across direct conversations
- Multi-member group audio/video rooms through LiveKit, with membership-checked server-issued access tokens
- Browser-closed Web Push notifications through a service worker and VAPID subscriptions; members opt in per browser
- Short-lived TURN REST credentials for direct WebRTC calls when a TURN service is configured

## Supabase setup

See [SUPABASE_SETUP.md](SUPABASE_SETUP.md) for the complete database and service configuration. The release migrations are:

- `supabase/migrations/20261221_status_notifications.sql`
- `supabase/migrations/20261222_profile_picture_storage_policies.sql`
- `supabase/migrations/20261222_harden_trigger_function_permissions.sql`

Apply them in order to a new project. The connected DMA 26 Chat project already has the profile-storage and trigger-permission follow-up changes applied and verified.

## Known limitations

- LiveKit group calling, Web Push, TURN and the report moderation dashboard are implemented in code but require external credentials, the current database migration and live verification before use. End-to-end encryption for message content and attachments is not implemented; ordinary Supabase transport/storage protections are not equivalent to E2EE. Report moderation is available at `admin-reports.html` only to accounts with a trusted Supabase Auth `app_metadata.role=admin` claim.
- Incoming-call signaling subscribes to each direct conversation; exceptionally large chat lists may approach the Supabase Realtime channel quota.
- Reliable calling on restrictive networks may require TURN credentials.
- Profile-picture visibility uses private signed storage URLs; contact-aware rules depend on the existing contacts table having a recognized owner/contact column pair.
- Expired status rows and media are removed hourly by a Netlify scheduled function when its server-side Supabase environment variables are configured.
- Changes have not yet been live-tested against the production Supabase project.

# DMA 26 Chat — deployment and Supabase setup

## Automatic website deployment
The project is connected to GitHub and Netlify. Commits to `main` should trigger a Netlify production deploy automatically.

## One-time Supabase database setup
The new status, notification, preference and private call-signaling features require additional database objects. In the Supabase dashboard:

1. Open **SQL Editor** for the DMA 26 Chat project.
2. Open the file `supabase/migrations/20261221_status_notifications.sql` in this repository.
3. Copy the complete SQL file into a new SQL Editor query and run it once.

The migration creates the status and status-view tables, notification and user-preference tables, a message-notification trigger, the private `status-media` storage bucket and its policies, Realtime publication entries, authenticated conversation-member policies for private call signaling, secure group administration RPCs, user-blocking and reporting controls, role-protected report-moderation RPCs, contact-aware messaging restrictions, private profile-photo storage access. It also updates the status bucket's allowed audio formats when rerun. The repository separately includes a scheduled Netlify function that removes expired status records and their uploaded media. The statements are written to be repeatable. If you ran any earlier version of this migration before the latest privacy, reporting, group-administration and call-security additions, run the complete current file again once. You do not need to run it separately for each page.

Do not run the migration in separate fragments. If Supabase reports an error, stop and share the exact error before retrying.

### Profile-picture storage and database function hardening

The following follow-up migrations are also part of the release:

- `supabase/migrations/20261222_profile_picture_storage_policies.sql` creates or configures the private `profile-pictures` bucket and owner-folder upload/update/delete policies.
- `supabase/migrations/20261222_harden_trigger_function_permissions.sql` removes client EXECUTE permissions from trigger-only functions, fixes the message-notification trigger search path, and removes redundant older profile-picture write policies.

These two follow-up changes have already been applied to the connected DMA 26 Chat Supabase project and were checked against the live bucket and policy catalog. The profile-photo bucket is private, limits uploads to 5 MB, and accepts JPG, PNG, WEBP and GIF. Each account can write only within its own user-ID folder. Profile-photo viewing is controlled by the saved Everyone / My contacts / Nobody preference and signed URLs.

### Remaining Supabase Auth warning

The security scan still reports that leaked-password protection is disabled. Supabase documents this HaveIBeenPwned password check as a Pro-plan-and-above feature. Do not claim it is enabled on a Free project; enable it in Authentication settings if the project plan supports it. See [Supabase password security](https://supabase.com/docs/guides/auth/password-security).

The scan also flags authenticated access to several SECURITY DEFINER RPCs. These are application RPCs used for contacts, conversations, groups, blocking, calls, profile-photo visibility and moderation. Their EXECUTE privilege is limited to authenticated users (not anon), and the functions contain user, conversation-membership, group-admin or trusted admin-claim checks. Trigger-only SECURITY DEFINER functions have had direct client EXECUTE revoked. These warnings are not the same as anonymous access, but should be re-reviewed if any RPC body or role grants change.


## Additional service integrations

The following server-side environment variables are used by the optional real-time services. Add them in Netlify Site configuration → Environment variables. Never put private keys in HTML, GitHub, or browser storage.

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Existing Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Existing Supabase service-role key; server-side only |
| `LIVEKIT_URL` | LiveKit Cloud project WebSocket URL (usually starts with `wss://`) |
| `LIVEKIT_API_KEY` | LiveKit API key |
| `LIVEKIT_API_SECRET` | LiveKit API secret |
| `TURN_URLS` | Comma-separated TURN/TURNS URLs for direct WebRTC calls |
| `TURN_SHARED_SECRET` | TURN REST shared secret used to mint one-hour temporary credentials |
| `VAPID_PUBLIC_KEY` | Web Push public key |
| `VAPID_PRIVATE_KEY` | Web Push private key; server-side only |
| `VAPID_SUBJECT` | Contact URI such as `mailto:YOUR_ADMIN_EMAIL` |

### Group voice and video calls

The chat page uses LiveKit's browser SDK. Create a LiveKit Cloud project (or operate a compatible self-hosted LiveKit server), then set `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` in Netlify. The Netlify token function verifies the signed-in Supabase user and confirms group membership before issuing a one-hour room token. API secrets never go to the browser. Group calls are SFU-based and can support multiple group members; call quality, participant limits and media usage depend on the LiveKit plan/server you choose.

### TURN for restrictive networks

For direct one-to-one WebRTC calls, configure a TURN provider or your own coturn server with TURN REST shared-secret authentication. Set `TURN_URLS` to the provider's `turn:`/`turns:` endpoints and `TURN_SHARED_SECRET` to its shared secret. The RTC config function returns short-lived, user-scoped credentials; do not use permanent TURN usernames/passwords in the browser. LiveKit Cloud manages relay connectivity for LiveKit group calls separately; this TURN setting is for the existing direct WebRTC calls.

### Browser-closed push notifications

The notifications page now has an Enable/Disable browser notifications control. The service worker receives push events and can open the matching conversation or group call. Generate a VAPID key pair in a trusted terminal with `npx web-push generate-vapid-keys`, then store both keys in Netlify environment variables; store the public key as `VAPID_PUBLIC_KEY`, the private key as `VAPID_PRIVATE_KEY`, and set `VAPID_SUBJECT` to a real administrator contact URI. Do not commit either key. The scheduled Netlify function checks pending notifications once per minute and sends privacy-preserving generic push text. Members must enable notifications on each device/browser they want to use. Push requires HTTPS and browser permission.

### Assigning the report administrator

The report dashboard is protected by the trusted Supabase Auth `app_metadata.role=admin` claim. To assign the operator account, open the Supabase SQL Editor as the project owner and run the following after replacing the email with the exact email used to sign in to DMA 26 Chat:

```sql
update auth.users
set raw_app_meta_data =
  coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin')
where lower(email) = lower('YOUR_LOGIN_EMAIL');
```

Confirm exactly one row was updated. Then sign out and sign back in so the new claim appears in the session token. Never put this assignment in a browser RPC or allow ordinary users to call it. To revoke this dashboard access later:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'role'
where lower(email) = lower('YOUR_LOGIN_EMAIL');
```

## Current implementation notes

- Private one-to-one chats: text messages, images, videos, documents and recorded voice notes.
- Live presence, typing indicators and read receipts are implemented in the chat page. Group double ticks wait until every other group member has a read receipt.
- Group creation and nickname-based member selection use the existing `conversations` and `conversation_members` tables. The existing Supabase group-creation trigger assigns the creator as the first administrator. Group admins can rename groups, add/remove members, promote/demote admins, leave groups, and delete groups; server-side RPCs enforce admin permissions and prevent a group from losing its last administrator.
- Status updates are stored in Supabase and become invisible in the feed after 24 hours. A Netlify scheduled function removes expired status rows and their uploaded media hourly. To enable it, add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as Netlify environment variables. The service-role key must remain a private server-side secret and must never be placed in browser code. Authors can delete their own statuses and see recorded view counts. Current audience choices are all DMA 26 members or only the author.
- Message notifications are created by a database trigger and delivered live through Realtime.
- Account deletion is available from Privacy & Security. It requires the account password again and a typed DELETE confirmation; the server verifies the session and removes the Auth account, related database rows and known user-owned media. The server-side function uses `SUPABASE_SERVICE_ROLE_KEY`, which must remain private.
- Privacy preferences are stored per account. Online presence, last-seen updates and read-receipt sending respect the corresponding saved switches. Profile photos use private signed URLs and the selected Everyone/My contacts/Nobody visibility rule. Direct-message sending respects Everyone/My contacts/Nobody; group chats remain available to their members.
- One-to-one voice and video calling uses browser WebRTC and private Supabase Realtime signaling. The chat page subscribes to each of the member’s direct-conversation signaling channels, so an incoming call can ring while another conversation is open. Calls require HTTPS and microphone/camera permission. Each direct conversation uses a private channel, so very large chat lists may approach the project’s Realtime concurrent-channel quota. The included STUN servers do not replace a TURN relay; some restrictive mobile or corporate networks may need TURN configuration for reliable calls.
- LiveKit group audio/video calling and browser-closed Web Push are now implemented in the code, but remain inactive until their service credentials are configured and the live setup is tested. Direct one-to-one WebRTC calls can use time-limited TURN credentials when configured. End-to-end encryption for chat messages and attachments is not implemented. Blocking is enforced for direct messages and direct calls; group conversations remain available when a member blocks another member. The in-app report moderation page is `admin-reports.html`; its database RPCs require the trusted Supabase Auth `app_metadata.role` claim to equal `admin`. Assign that claim only through the trusted Supabase SQL Editor procedure above—never from browser-side user metadata—and have the administrator sign out and back in after the claim is changed. Ordinary signed-in users cannot list reports or change report statuses. The contact-aware checks use the existing directed `contacts.user_id` and `contacts.contact_id` relationship: a person counts as your contact only if you added them.

## Security
Never put a Supabase service-role key in browser code. The frontend uses only the Supabase publishable key. Keep Row Level Security enabled on all user data tables.

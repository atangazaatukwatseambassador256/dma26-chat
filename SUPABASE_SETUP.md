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

## Current implementation notes

- Private one-to-one chats: text messages, images, videos, documents and recorded voice notes.
- Live presence, typing indicators and read receipts are implemented in the chat page. Group double ticks wait until every other group member has a read receipt.
- Group creation and nickname-based member selection use the existing `conversations` and `conversation_members` tables. The existing Supabase group-creation trigger assigns the creator as the first administrator. Group admins can rename groups, add/remove members, promote/demote admins, leave groups, and delete groups; server-side RPCs enforce admin permissions and prevent a group from losing its last administrator.
- Status updates are stored in Supabase and become invisible in the feed after 24 hours. A Netlify scheduled function removes expired status rows and their uploaded media hourly. To enable it, add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as Netlify environment variables. The service-role key must remain a private server-side secret and must never be placed in browser code. Authors can delete their own statuses and see recorded view counts. Current audience choices are all DMA 26 members or only the author.
- Message notifications are created by a database trigger and delivered live through Realtime.
- Account deletion is available from Privacy & Security. It requires the account password again and a typed DELETE confirmation; the server verifies the session and removes the Auth account, related database rows and known user-owned media. The server-side function uses `SUPABASE_SERVICE_ROLE_KEY`, which must remain private.
- Privacy preferences are stored per account. Online presence, last-seen updates and read-receipt sending respect the corresponding saved switches. Profile photos use private signed URLs and the selected Everyone/My contacts/Nobody visibility rule. Direct-message sending respects Everyone/My contacts/Nobody; group chats remain available to their members.
- One-to-one voice and video calling uses browser WebRTC and private Supabase Realtime signaling. The chat page subscribes to each of the member’s direct-conversation signaling channels, so an incoming call can ring while another conversation is open. Calls require HTTPS and microphone/camera permission. Each direct conversation uses a private channel, so very large chat lists may approach the project’s Realtime concurrent-channel quota. The included STUN servers do not replace a TURN relay; some restrictive mobile or corporate networks may need TURN configuration for reliable calls.
- Group calling, push notifications when the browser is closed, and end-to-end encryption are not implemented. Blocking is enforced for direct messages and direct calls; group conversations remain available when a member blocks another member. The in-app report moderation page is `admin-reports.html`; its database RPCs require the trusted Supabase Auth `app_metadata.role` claim to equal `admin`. Assign that claim only through a trusted Auth administrator operation—never from browser-side user metadata—and have the administrator sign out and back in after the claim is changed. Ordinary signed-in users cannot list reports or change report statuses. The contact-aware checks use the existing directed `contacts.user_id` and `contacts.contact_id` relationship: a person counts as your contact only if you added them.

## Security
Never put a Supabase service-role key in browser code. The frontend uses only the Supabase publishable key. Keep Row Level Security enabled on all user data tables.

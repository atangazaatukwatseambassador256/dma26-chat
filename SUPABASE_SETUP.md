# DMA 26 Chat — deployment and Supabase setup

## Automatic website deployment
The project is connected to GitHub and Netlify. Commits to `main` should trigger a Netlify production deploy automatically.

## One-time Supabase database setup
The new status, notification, preference and private call-signaling features require additional database objects. In the Supabase dashboard:

1. Open **SQL Editor** for the DMA 26 Chat project.
2. Open the file `supabase/migrations/20261221_status_notifications.sql` in this repository.
3. Copy the complete SQL file into a new SQL Editor query and run it once.

The migration creates the status and status-view tables, notification and user-preference tables, a message-notification trigger, the private `status-media` storage bucket and its policies, Realtime publication entries, authenticated conversation-member policies for private call signaling, secure group administration RPCs, and user-blocking controls with direct-message enforcement. It also updates the status bucket's allowed audio formats when rerun. The statements are written to be repeatable. If you already ran an earlier copy of this migration before the group-administration additions, run the complete current file again once so the new RPC functions and storage MIME updates are installed; you do not need to run it separately for each page.

Do not run the migration in separate fragments. If Supabase reports an error, stop and share the exact error before retrying.

## Current implementation notes

- Private one-to-one chats: text messages, images, videos, documents and recorded voice notes.
- Live presence, typing indicators and read receipts are implemented in the chat page. Group double ticks wait until every other group member has a read receipt.
- Group creation and nickname-based member selection use the existing `conversations` and `conversation_members` tables. Group admins can rename groups, add/remove members, promote/demote admins, leave groups, and delete groups; server-side RPCs enforce admin permissions and prevent a group from losing its last administrator.
- Status updates are stored in Supabase and become invisible in the feed after 24 hours; expired rows and media are not yet physically purged. Authors can delete their own statuses and see recorded view counts. Current audience choices are all DMA 26 members or only the author.
- Message notifications are created by a database trigger and delivered live through Realtime.
- Privacy preferences are stored per account. Online presence, last-seen updates and read-receipt sending respect the corresponding saved switches.
- One-to-one voice and video calling uses browser WebRTC and private Supabase Realtime signaling. Calls require HTTPS and microphone/camera permission. The included STUN servers do not replace a TURN relay; some restrictive mobile or corporate networks may need TURN configuration for reliable calls.
- Group calling, push notifications when the browser is closed, end-to-end encryption, and full enforcement of profile-picture visibility and who-can-message preferences are not yet implemented. Blocking is enforced for direct messages and direct calls; group conversations remain available when a member blocks another member. The `Nobody` message preference is also enforced for direct messages. The `My contacts` choice and profile-picture visibility are stored but are not yet fully enforced.

## Security
Never put a Supabase service-role key in browser code. The frontend uses only the Supabase publishable key. Keep Row Level Security enabled on all user data tables.

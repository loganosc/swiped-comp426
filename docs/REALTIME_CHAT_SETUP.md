# Real-time Chat Setup Guide

## Supabase Real-time Configuration

The live chat feature uses Supabase's real-time functionality with both **Postgres Changes** and **Broadcast** events.

### Required Supabase Setup

1. **Enable Real-time for the `messages` table:**
   - Go to your Supabase Dashboard
   - Navigate to Database → Replication
   - Find the `messages` table
   - Enable real-time for INSERT events

2. **Enable Broadcast:**
   - Broadcast is enabled by default in Supabase
   - No additional configuration needed

### How It Works

#### 1. **Postgres Changes (Database-level)**

- Listens for new INSERT events on the `messages` table
- Filters by `conversation_id` to only receive messages for the active conversation
- Automatically triggers a refetch when a new message is detected

#### 2. **Broadcast (Application-level)**

- Sends immediate notifications when a user sends a message
- Uses the `broadcastMessageChange()` function from `utils/supabase/realtime.ts`
- Provides instant feedback without waiting for database replication

#### 3. **Auto-scroll**

- Messages container automatically scrolls to the bottom when new messages arrive
- Smooth scrolling animation for better UX

### Testing Real-time Functionality

1. Open the chat page in two different browser windows (or use incognito mode)
2. Log in as different users in each window
3. Start a conversation between the two users
4. Send a message from one window
5. The message should appear instantly in the other window without refreshing

### Troubleshooting

**Messages not appearing in real-time:**

1. Check browser console for subscription status logs: `"Real-time subscription active for conversation: {id}"`
2. Verify Supabase real-time is enabled in your project settings
3. Check that the `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` environment variables are set correctly
4. Ensure your Supabase project has real-time enabled (free tier includes real-time)

**Broadcast not working:**

- Check network tab for websocket connections to Supabase
- Verify no firewall or network restrictions are blocking websockets
- Check Supabase project status page for any service disruptions

### Implementation Details

**Frontend (`pages/chat.tsx`):**

- Sets up real-time channel subscription when a conversation is selected
- Listens for both `postgres_changes` and `broadcast` events
- Automatically unsubscribes when switching conversations or leaving the page

**Backend (`server/api/routers/messages.ts`):**

- Inserts messages into the database
- Database trigger automatically notifies subscribed clients via postgres_changes

**Broadcast Helper (`utils/supabase/realtime.ts`):**

- Provides `broadcastMessageChange()` function
- Sends broadcast events to notify other clients immediately
- Works alongside database changes for redundant real-time updates

### Performance Notes

- Messages are fetched with pagination (50 messages at a time)
- Real-time subscriptions are channel-specific, reducing unnecessary network traffic
- Auto-scroll only triggers when new messages arrive, not on every render

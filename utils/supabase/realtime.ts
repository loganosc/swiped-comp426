/**
 * This file contains the method used to broadcast to all connected clients that
 * the current user's status has changed.
 *
 * @author Ajay Gandecha <agandecha@unc.edu>
 * @author Jade Keegan <jade@cs.unc.edu>
 */

import { SupabaseClient } from "@supabase/supabase-js";

/**
 * This function sends a message to the `user-change` realtime channel to broadcast that
 * the current user's status has changed. This is used throughout the app to notify
 * other clients that the user joined / left a channel or changed their display name /
 * profile image.
 *
 * Your goal is to send a `userStatusChange` event to the `user-change` realtime channel.
 * An empty payload is fine.
 *
 * @param supabase: SupabaseClient - The Supabase client used to send the message.
 */
export const broadcastUserChange = (supabase: SupabaseClient) => {
  supabase.channel("user-change").send({
    type: "broadcast",
    event: "userStatusChange",
    payload: {},
  });
};

/**
 * Broadcast a message change event to notify other clients that a new message
 * has been sent in a conversation.
 *
 * @param supabase: SupabaseClient - The Supabase client used to send the message.
 * @param conversationId: string - The ID of the conversation where the message was sent.
 */
export const broadcastMessageChange = (
  supabase: SupabaseClient,
  conversationId: string,
) => {
  supabase.channel(`conversation:${conversationId}`).send({
    type: "broadcast",
    event: "messageChange",
    payload: { conversationId },
  });
};

/**
 * Broadcast a transaction change event so both participants update their
 * transaction cards in realtime.
 *
 * @param supabase Supabase client
 * @param conversationId Conversation whose transactions changed
 */
export const broadcastTransactionChange = (
  supabase: SupabaseClient,
  conversationId: string,
) => {
  supabase.channel(`conversation:${conversationId}`).send({
    type: "broadcast",
    event: "transactionChange",
    payload: { conversationId },
  });
};

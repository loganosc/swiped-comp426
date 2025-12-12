/**
 * This file contains all of the Zod validation models
 * used to ensure that our tRPC API functions accept
 * input data in the correct format.
 */

import { z } from "zod";
import { postTypeEnum, swipeStatusEnum } from "@/server/db/schema";

export const ProfileIdentity = z.object({ profileId: z.string() });

export const NewProfileImage = z.object({
  avatarUrl: z.string().url().optional(),
});

export const NewDisplayName = z.object({
  newDisplayName: z.string(),
});

export const NewProfile = z.object({
  displayName: z.string(),
  username: z.string(),
});

export const SwipeIdentity = z.object({
  swipeId: z.string().uuid(),
});

export const SwipePostType = z.enum(postTypeEnum.enumValues);
export const SwipeStatus = z.enum(swipeStatusEnum.enumValues);

export const NewSwipe = z
  .object({
    // Both ISO datetime strings
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),

    diningHall: z.string().min(1),
    postType: SwipePostType,
    price: z
      .string()
      .regex(/^\d+(\.\d{1,2})?$/, "Price must be a valid decimal number."),
    notes: z.string().max(500).optional(),
  })
  .refine((data) => new Date(data.endTime) > new Date(data.startTime), {
    message: "End time must be after start time.",
    path: ["endTime"],
  });

export const SwipeListFilters = z.object({
  postType: SwipePostType.optional(),
  diningHall: z.string().optional(),
  // if true, API will filter out swipes created by the current user
  excludeSelf: z.boolean().optional().default(true),
});

export const SwipeStatusUpdate = z.object({
  swipeId: z.string().uuid(),
  status: SwipeStatus,
});

export const SwipePriceUpdate = z.object({
  swipeId: z.string().uuid(),
  price: z.number().positive(),
});

//Conversations

export const ConversationIdentity = z.object({
  conversationId: z.string().uuid(),
});

// Start a conversation from a swipe
export const StartConversation = z.object({
  swipeId: z.string().uuid(),
});

//Messages

// For listing all messages in one conversation
export const ConversationMessagesRequest = z.object({
  conversationId: z.string().uuid(),
  // optional pagination if we want to add it later
  textSearch: z.string().optional(),
  cursor: z.number().optional(),
});

// For sending a new message
export const NewMessage = z.object({
  conversationId: z.string().uuid(),
  content: z.string().min(1),
  attachmentUrl: z.string().url().optional(),
});

// For deleting a message
export const MessageIdentity = z.object({
  messageId: z.string().uuid(),
});

// Transactions table

export const NewTransaction = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("conversation"),
    conversationId: z.string().uuid(),
    swipeId: z.string().uuid(),
  }),
  z.object({
    kind: z.literal("swipe"),
    swipeId: z.string().uuid(),
  }),
]);

export const TransactionIdentity = z.object({
  transactionId: z.string().uuid(),
});

export const ProposePrice = z.object({
  transactionId: z.string().uuid(),
  proposedPrice: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "Price must be a valid decimal number."),
});

export const AcceptProposal = z.object({
  transactionId: z.string().uuid(),
});

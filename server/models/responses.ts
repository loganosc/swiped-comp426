/**
 * This file contains all of the Zod validation models
 * used to ensure that our tRPC API functions return data
 * in the correct shape.
 */

import { z } from "zod";
import { convertKeysToCamelCase } from "../api/helpers/camel-case";
import { transactionStatusEnum } from "../db/schema";

export const Profile = z.object({
  id: z.string(),
  displayName: z.string(),
  username: z.string(),
  avatarUrl: z.string().nullable(),
});

export const Swipe = z.object({
  id: z.string(),
  startTime: z.string().or(z.date()),
  endTime: z.string().or(z.date()),
  diningHall: z.string(),
  postType: z.enum(["buy", "sell"]),
  status: z.enum(["open", "pending", "completed", "cancelled"]),
  notes: z.string().nullable(),
  price: z.string(), // Drizzle numeric: string
  createdAt: z.string().or(z.date()),
  updatedAt: z.string().or(z.date()),
  swipeCreatorId: z.string().nullable(),
});

export const SwipeListItem = Swipe.pick({
  id: true,
  diningHall: true,
  startTime: true,
  endTime: true,
  postType: true,
  status: true,
  price: true,
});

export const Conversation = z.object({
  id: z.string(),
  buyerId: z.string(),
  sellerId: z.string(),
  createdAt: z.string().or(z.date()),
});

/** Often useful for UI: include swipe + last message */
export const ConversationSummary = z.object({
  conversation: Conversation,
  swipe: Swipe.optional(),
  lastMessage: z
    .object({
      id: z.string(),
      content: z.string().nullable(),
      createdAt: z.string().or(z.date()).nullable(),
      authorId: z.string().nullable(),
    })
    .nullable()
    .optional(),
});

// Messages

/** Full message with author */
export const Message = z.object({
  id: z.string(),
  content: z.string().nullable(),
  createdAt: z.string().or(z.date()),
  attachmentUrl: z.string().nullable(),
  author: Profile.optional().nullable(), // included if you join, null for system messages
  authorId: z.string().nullable(), // raw FK
  conversationId: z.string(),
});

/** For optimized reads (camel-case) */
export const DraftMessage = z.preprocess(
  (data) => convertKeysToCamelCase(data),
  z.object({
    id: z.string(),
    content: z.string().nullable(),
    authorId: z.string(),
    conversationId: z.string(),
    attachmentUrl: z.string().nullable(),
    createdAt: z.coerce.date().nullable(),
  }),
);

export const Transaction = z.object({
  id: z.string(),
  swipeId: z.string(),
  buyerId: z.string(),
  sellerId: z.string(),
  conversationId: z.string(),
  amount: z.string(), // numeric -> string
  proposedPrice: z.string().nullable(), // numeric -> string
  createdAt: z.string().or(z.date()),
  status: z.enum(transactionStatusEnum.enumValues),
});

export const TransactionWithSwipe = z.object({
  transaction: Transaction,
  swipe: Swipe.optional(),
});

export const ConversationTransaction = Transaction.pick({
  id: true,
  swipeId: true,
  buyerId: true,
  sellerId: true,
  amount: true,
  proposedPrice: true,
  status: true,
}).extend({
  swipe: SwipeListItem,
});
export type ConversationTransaction = z.infer<typeof ConversationTransaction>;

// For conversation display
export const RichConversation = Conversation.extend({
  buyer: Profile,
  seller: Profile,
  transactions: z.array(ConversationTransaction),
});
export type RichConversation = z.infer<typeof RichConversation>;

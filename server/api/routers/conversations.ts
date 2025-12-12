/**
 * A conversation is uniquely identified by the pair of users.
 *
 * For a given buyer/seller pair, we reuse the same conversation
 * even if they talk about multiple swipes or their roles flip.
 */

import { createTRPCRouter, protectedProcedure } from "../trpc";
import { Conversation, RichConversation } from "@/server/models/responses";
import { db } from "@/server/db";
import { and, eq, or, desc, sql } from "drizzle-orm";
import {
  conversationsTable,
  swipesTable,
  messagesTable,
  conversationReadStatusTable,
} from "@/server/db/schema";
import { TRPCError } from "@trpc/server";
import {
  ConversationIdentity,
  StartConversation,
} from "@/server/models/inputs";
import z from "zod";

/** Ensures the current user is part of the conversation. */
async function getConversationAndEnforceParticipation(
  subject: { id: string },
  conversationId: string,
) {
  const conversation = await db.query.conversationsTable.findFirst({
    where: and(
      eq(conversationsTable.id, conversationId),
      or(
        eq(conversationsTable.buyerId, subject.id),
        eq(conversationsTable.sellerId, subject.id),
      ),
    ),
  });

  if (!conversation) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "The conversation does not exist or you do not have access.",
    });
  }

  return conversation;
}

/** Gets a single conversation by ID, enforcing that the user is a participant. */
const getConversation = protectedProcedure
  .input(ConversationIdentity)
  .output(Conversation)
  .query(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { conversationId } = input;

    const conversation = await getConversationAndEnforceParticipation(
      subject,
      conversationId,
    );

    return Conversation.parse(conversation);
  });

/** Gets all conversations for the current user (as buyer or seller). */
const getMyConversations = protectedProcedure
  .input(z.void())
  .output(z.array(RichConversation))
  .query(async ({ ctx }) => {
    const { subject } = ctx;

    const conversations = await db.query.conversationsTable.findMany({
      where: or(
        eq(conversationsTable.buyerId, subject.id),
        eq(conversationsTable.sellerId, subject.id),
      ),
      orderBy: (t, { desc }) => [desc(t.createdAt)],
      with: {
        buyer: {
          columns: {
            id: true,
            displayName: true,
            username: true,
            avatarUrl: true,
          },
        },
        seller: {
          columns: {
            id: true,
            displayName: true,
            username: true,
            avatarUrl: true,
          },
        },
        transactions: {
          columns: {
            id: true,
            buyerId: true,
            sellerId: true,
            swipeId: true,
            amount: true,
            proposedPrice: true,
            status: true,
          },
          with: {
            swipe: {
              columns: {
                id: true,
                diningHall: true,
                postType: true,
                status: true,
                price: true,
                startTime: true,
                endTime: true,
              },
            },
          },
        },
      },
    });

    return conversations;
  });

/**
 * Starts (or fetches) a conversation between the current user
 * and the swipe creator for a given swipe.
 *
 * If a conversation already exists between these two users,
 * it returns the existing one.
 */
const startConversation = protectedProcedure
  .input(StartConversation)
  .output(Conversation)
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { swipeId } = input;

    // 1. Get the swipe
    const swipe = await db.query.swipesTable.findFirst({
      where: eq(swipesTable.id, swipeId),
      columns: {
        id: true,
        postType: true,
        swipeCreatorId: true,
      },
    });

    if (!swipe) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "The swipe does not exist.",
      });
    }

    if (!swipe.swipeCreatorId) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Swipe is missing a creator.",
      });
    }

    const currentUserId = subject.id;
    const otherUserId = swipe.swipeCreatorId;

    if (otherUserId === currentUserId) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "You cannot start a conversation with yourself.",
      });
    }

    // Canonicalize the pair of users
    // Always store the same ordering for any two users,
    // regardless of who is buyer/seller in this particular swipe.
    const [firstUserId, secondUserId] =
      currentUserId < otherUserId
        ? [currentUserId, otherUserId]
        : [otherUserId, currentUserId];

    // Look up an existing conversation for this unordered pair
    // Support both (first, second) and (second, first) so old data still works.
    const existing = await db.query.conversationsTable.findFirst({
      where: or(
        and(
          eq(conversationsTable.buyerId, firstUserId),
          eq(conversationsTable.sellerId, secondUserId),
        ),
        and(
          eq(conversationsTable.buyerId, secondUserId),
          eq(conversationsTable.sellerId, firstUserId),
        ),
      ),
    });

    if (existing) {
      return Conversation.parse(existing);
    }

    if (existing) {
      return Conversation.parse(existing);
    }

    // Create a new conversation using the canonical ordering
    const [conversation] = await db
      .insert(conversationsTable)
      .values({
        buyerId: firstUserId,
        sellerId: secondUserId,
      })
      .returning();

    // Send an automated welcome message
    await db.insert(messagesTable).values({
      content:
        "Conversation started! Feel free to discuss the details of the meal swipe.",
      authorId: null, // System message
      conversationId: conversation.id,
    });

    return Conversation.parse(conversation);
  });

/** Marks a conversation as read by updating/creating the read status */
const markConversationAsRead = protectedProcedure
  .input(ConversationIdentity)
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { conversationId } = input;

    // Verify user is part of the conversation
    await getConversationAndEnforceParticipation(subject, conversationId);

    // Get the latest message in the conversation
    const latestMessage = await db.query.messagesTable.findFirst({
      where: eq(messagesTable.conversationId, conversationId),
      orderBy: desc(messagesTable.createdAt),
    });

    if (!latestMessage) {
      return; // No messages to mark as read
    }

    // Upsert the read status
    await db
      .insert(conversationReadStatusTable)
      .values({
        conversationId,
        userId: subject.id,
        lastReadMessageId: latestMessage.id,
        lastReadAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          conversationReadStatusTable.conversationId,
          conversationReadStatusTable.userId,
        ],
        set: {
          lastReadMessageId: latestMessage.id,
          lastReadAt: new Date(),
        },
      });
  });

/** Gets unread message counts for all user's conversations */
const getUnreadCounts = protectedProcedure
  .output(
    z.array(
      z.object({
        conversationId: z.string(),
        unreadCount: z.number(),
      }),
    ),
  )
  .query(async ({ ctx }) => {
    const { subject } = ctx;
    const userId = subject.id;

    const unreadCounts = await db
      .select({
        conversationId: conversationsTable.id,
        unreadCount: sql<number>`
          COALESCE(
            SUM(
              CASE
                WHEN ${messagesTable.id} IS NULL THEN 0
                WHEN ${messagesTable.authorId} = ${userId} THEN 0
                WHEN ${conversationReadStatusTable.id} IS NULL THEN 1
                WHEN ${messagesTable.createdAt} > ${conversationReadStatusTable.lastReadAt} THEN 1
                ELSE 0
              END
            ),
            0
          )
        `,
      })
      .from(conversationsTable)
      .leftJoin(
        conversationReadStatusTable,
        and(
          eq(conversationReadStatusTable.conversationId, conversationsTable.id),
          eq(conversationReadStatusTable.userId, userId),
        ),
      )
      .leftJoin(
        messagesTable,
        eq(messagesTable.conversationId, conversationsTable.id),
      )
      .where(
        or(
          eq(conversationsTable.buyerId, userId),
          eq(conversationsTable.sellerId, userId),
        ),
      )
      .groupBy(conversationsTable.id);

    return unreadCounts.map((row) => ({
      conversationId: row.conversationId,
      unreadCount: Number(row.unreadCount ?? 0),
    }));
  });

/**
 * Router for all conversation-related APIs.
 */
export const conversationsApiRouter = createTRPCRouter({
  getConversation,
  getMyConversations,
  startConversation,
  markConversationAsRead,
  getUnreadCounts,
});

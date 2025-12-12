import { createTRPCRouter, protectedProcedure } from "../trpc";
import { Message } from "@/server/models/responses";
import { db } from "@/server/db";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { messagesTable, conversationsTable } from "@/server/db/schema";
import {
  ConversationMessagesRequest,
  NewMessage,
  MessageIdentity,
} from "@/server/models/inputs";
import { TRPCError } from "@trpc/server";

/** Ensure the current user is a participant in the conversation. */
async function enforceConversationMembership(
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

/** Gets a paginated list of messages for a conversation, with optional text search. */
const getConversationMessages = protectedProcedure
  .input(ConversationMessagesRequest)
  .output(Message.array())
  .query(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { conversationId, cursor = 0, textSearch } = input;

    await enforceConversationMembership(subject, conversationId);

    const filter = textSearch
      ? and(
          eq(messagesTable.conversationId, conversationId),
          sql`to_tsvector('english', ${messagesTable.content}) @@ plainto_tsquery('english', ${textSearch})`,
        )
      : eq(messagesTable.conversationId, conversationId);

    const messages = await db.query.messagesTable.findMany({
      where: filter,
      orderBy: desc(messagesTable.createdAt),
      offset: cursor,
      limit: 50, // fetch up to 50 at a time
      columns: {
        id: true,
        content: true,
        createdAt: true,
        attachmentUrl: true,
        authorId: true,
        conversationId: true,
      },
      with: {
        author: {
          columns: {
            id: true,
            displayName: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });

    return Message.array().parse(messages);
  });

/** Sends a message inside a conversation. */
const sendMessage = protectedProcedure
  .input(NewMessage)
  .output(Message)
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { conversationId, content, attachmentUrl } = input;

    await enforceConversationMembership(subject, conversationId);

    // Insert the raw message
    const [inserted] = await db
      .insert(messagesTable)
      .values({
        content,
        attachmentUrl: attachmentUrl ?? null,
        authorId: subject.id,
        conversationId,
      })
      .returning({
        id: messagesTable.id,
      });

    // Re-fetch it with author to match `Message` schema
    const message = await db.query.messagesTable.findFirst({
      where: eq(messagesTable.id, inserted.id),
      columns: {
        id: true,
        content: true,
        createdAt: true,
        attachmentUrl: true,
        authorId: true,
        conversationId: true,
      },
      with: {
        author: {
          columns: {
            id: true,
            displayName: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });

    if (!message) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to fetch the newly created message.",
      });
    }

    return Message.parse(message);
  });

/** Deletes a message if the user is the author. */
const deleteMessage = protectedProcedure
  .input(MessageIdentity)
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { messageId } = input;

    // Find the message
    const message = await db.query.messagesTable.findFirst({
      where: eq(messagesTable.id, messageId),
      columns: {
        id: true,
        authorId: true,
        conversationId: true,
      },
    });

    if (!message) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "The message does not exist.",
      });
    }

    // Ensure the user is a member of the conversation
    await enforceConversationMembership(subject, message.conversationId);

    // Ensure the user is the author of the message
    if (message.authorId !== subject.id) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You can only delete your own messages.",
      });
    }

    // Delete the message
    await db.delete(messagesTable).where(eq(messagesTable.id, messageId));
  });

/**
 * Router for all messages-related APIs.
 */
export const messagesApiRouter = createTRPCRouter({
  getConversationMessages,
  sendMessage,
  deleteMessage,
});

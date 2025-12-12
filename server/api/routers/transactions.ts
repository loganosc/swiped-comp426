import { createTRPCRouter, protectedProcedure } from "../trpc";
import { TRPCError } from "@trpc/server";
import { db } from "@/server/db";
import { and, eq, not, or } from "drizzle-orm";
import {
  swipesTable,
  conversationsTable,
  transactionsTable,
  messagesTable,
  profilesTable,
} from "@/server/db/schema";
import {
  NewTransaction,
  TransactionIdentity,
  ProposePrice,
  AcceptProposal,
} from "@/server/models/inputs";
import { TransactionWithSwipe } from "@/server/models/responses";
import z from "zod";

type SwipeRecord = typeof swipesTable.$inferSelect;

async function assertSwipeAvailable(swipe: SwipeRecord) {
  if (swipe.status !== "open") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This swipe is no longer available.",
    });
  }

  const existingCompletedTx = await db.query.transactionsTable.findFirst({
    where: and(
      eq(transactionsTable.swipeId, swipe.id),
      eq(transactionsTable.status, "completed"),
    ),
  });

  if (existingCompletedTx) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This swipe already has a completed transaction.",
    });
  }
}

// This should probably live in a db transaction to avoid races but it's chill
const createTransaction = protectedProcedure
  .input(NewTransaction)
  .output(TransactionWithSwipe)
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;

    // Negotiate
    if (input.kind === "conversation") {
      const { conversationId, swipeId } = input;

      const conversation = await db.query.conversationsTable.findFirst({
        where: and(
          eq(conversationsTable.id, conversationId),
          or(
            eq(conversationsTable.buyerId, subject.id),
            eq(conversationsTable.sellerId, subject.id),
          ),
        ),
        columns: {
          id: true,
          buyerId: true,
          sellerId: true,
        },
      });

      if (!conversation) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found or you are not a participant.",
        });
      }

      const swipe = await db.query.swipesTable.findFirst({
        where: eq(swipesTable.id, swipeId),
      });

      if (!swipe) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Swipe for this conversation no longer exists.",
        });
      }

      await assertSwipeAvailable(swipe);

      if (!swipe.swipeCreatorId) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Swipe is missing a creator.",
        });
      }

      // Optionally enforce that the swipe belongs to one of the participants
      if (
        swipe.swipeCreatorId !== conversation.buyerId &&
        swipe.swipeCreatorId !== conversation.sellerId
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This swipe does not belong to either participant.",
        });
      }

      const counterpartyId =
        conversation.buyerId === swipe.swipeCreatorId
          ? conversation.sellerId
          : conversation.buyerId;

      if (!counterpartyId) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Conversation is missing a participant.",
        });
      }

      const isSell = swipe.postType === "sell";
      const buyerId = isSell ? counterpartyId : swipe.swipeCreatorId;
      const sellerId = isSell ? swipe.swipeCreatorId : counterpartyId;

      if (buyerId === sellerId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Buyer and seller cannot be the same person.",
        });
      }

      const existingTx = await db.query.transactionsTable.findFirst({
        where: and(
          eq(transactionsTable.swipeId, swipe.id),
          eq(transactionsTable.status, "completed"),
        ),
      });

      if (existingTx) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This swipe already has a completed transaction.",
        });
      }

      const userTx = await db.query.transactionsTable.findFirst({
        where: and(
          eq(transactionsTable.swipeId, swipe.id),
          eq(transactionsTable.buyerId, buyerId),
        ),
      });

      let newTx: typeof userTx | undefined;

      if (!userTx) {
        [newTx] = await db
          .insert(transactionsTable)
          .values({
            swipeId: swipe.id,
            buyerId,
            sellerId,
            conversationId: conversation.id,
            amount: "0",
            status: "initiated",
          })
          .returning();
      }

      // Mark the swipe as completed
      // No. They're still negotiating. Do this after negotiations complete.
      // await db
      //   .update(swipesTable)
      //   .set({ status: "completed", updatedAt: new Date() })
      //   .where(eq(swipesTable.id, swipe.id));

      // Get buyer and seller profiles for personalized messages
      if (newTx) {
        const buyer = await db.query.profilesTable.findFirst({
          where: eq(profilesTable.id, buyerId),
          columns: { displayName: true },
        });
        const seller = await db.query.profilesTable.findFirst({
          where: eq(profilesTable.id, sellerId),
          columns: { displayName: true },
        });

        const buyerName = buyer?.displayName || "A buyer";
        const sellerName = seller?.displayName || "the seller";
        // const formattedPrice = `$${parseFloat(String(swipe.price)).toFixed(2)}`;

        // Send one transaction completion message visible to both users
        await db.insert(messagesTable).values({
          content: `${buyerName} would like to haggle on ${sellerName}'s swipe.`,
          authorId: null, // System message
          conversationId: conversation.id,
        });
      }

      // Fetch complete updated swipe data
      const updatedSwipe = await db.query.swipesTable.findFirst({
        where: eq(swipesTable.id, swipe.id),
      });

      return TransactionWithSwipe.parse({
        transaction: userTx ?? newTx,
        swipe: updatedSwipe,
      });
    }

    // Direct transaction from swipe (Purchase button)
    const { swipeId } = input;

    const swipe = await db.query.swipesTable.findFirst({
      where: eq(swipesTable.id, swipeId),
    });

    if (!swipe) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Swipe not found.",
      });
    }

    await assertSwipeAvailable(swipe);

    if (!swipe.swipeCreatorId) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Swipe is missing a creator.",
      });
    }

    if (swipe.swipeCreatorId === subject.id) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "You cannot buy your own swipe.",
      });
    }

    const isSell = swipe.postType === "sell";
    const buyerId = isSell ? subject.id : swipe.swipeCreatorId;
    const sellerId = isSell ? swipe.swipeCreatorId : subject.id;

    const [firstUserId, secondUserId] =
      buyerId < sellerId ? [buyerId, sellerId] : [sellerId, buyerId];

    // Conversation is per buyer/seller pair (no swipeId on conversationsTable)
    let conversation = await db.query.conversationsTable.findFirst({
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

    if (!conversation) {
      const [created] = await db
        .insert(conversationsTable)
        .values({
          buyerId: firstUserId,
          sellerId: secondUserId,
        })
        .returning();
      conversation = created;

      // System welcome message on auto-created conversation
      await db.insert(messagesTable).values({
        content:
          "Conversation started! Feel free to discuss the details of the meal swipe.",
        authorId: null,
        conversationId: conversation.id,
      });
    }

    const existingTx = await db.query.transactionsTable.findFirst({
      where: and(
        eq(transactionsTable.swipeId, swipe.id),
        eq(transactionsTable.status, "completed"),
      ),
    });

    if (existingTx) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This swipe already has a completed transaction.",
      });
    }

    // Delete other transactions (if anybody is already negotiating)
    await db
      .delete(transactionsTable)
      .where(and(eq(transactionsTable.swipeId, swipe.id)))
      .execute();

    // Insert new transaction

    const [tx] = await db
      .insert(transactionsTable)
      .values({
        swipeId: swipe.id,
        buyerId,
        sellerId,
        conversationId: conversation.id,
        amount: swipe.price,
        status: "completed",
      })
      .returning();

    // Mark the swipe as completed
    await db
      .update(swipesTable)
      .set({ status: "completed", updatedAt: new Date() })
      .where(eq(swipesTable.id, swipe.id));

    // Get buyer and seller profiles for personalized messages
    const buyer = await db.query.profilesTable.findFirst({
      where: eq(profilesTable.id, buyerId),
      columns: { displayName: true },
    });
    const seller = await db.query.profilesTable.findFirst({
      where: eq(profilesTable.id, sellerId),
      columns: { displayName: true },
    });

    const buyerName = buyer?.displayName || "A buyer";
    const sellerName = seller?.displayName || "the seller";
    const formattedPrice = `$${parseFloat(String(swipe.price)).toFixed(2)}`;

    // Send one transaction completion message visible to both users
    await db.insert(messagesTable).values({
      content: `${buyerName} bought ${sellerName}'s meal swipe for ${formattedPrice}.`,
      authorId: null, // System message
      conversationId: conversation.id,
    });

    // Fetch complete updated swipe data
    const updatedSwipe = await db.query.swipesTable.findFirst({
      where: eq(swipesTable.id, swipe.id),
    });

    return TransactionWithSwipe.parse({
      transaction: tx,
      swipe: updatedSwipe,
    });
  });

const getTransaction = protectedProcedure
  .input(TransactionIdentity)
  .output(TransactionWithSwipe)
  .query(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { transactionId } = input;

    const tx = await db.query.transactionsTable.findFirst({
      where: and(
        eq(transactionsTable.id, transactionId),
        or(
          eq(transactionsTable.buyerId, subject.id),
          eq(transactionsTable.sellerId, subject.id),
        ),
      ),
      with: {
        swipe: true,
        conversation: true,
      },
    });

    if (!tx) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Transaction not found.",
      });
    }

    // Restructure to match TransactionWithSwipe format
    const { swipe, ...transaction } = tx;
    return TransactionWithSwipe.parse({
      transaction,
      swipe,
    });
  });

const completeNegotiation = protectedProcedure
  .output(z.void())
  // ID
  .input(z.string().uuid())
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;
    const id = input;
    const trx = await db.query.transactionsTable.findFirst({
      where: eq(transactionsTable.id, id),
      with: {
        swipe: true,
      },
    });

    // Validation
    if (!trx) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Transaction not found.",
      });
    }
    if (trx.buyerId != subject.id) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "This ain't your transaction son!",
      });
    }
    if (trx.status == "completed") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This transaction has already been completed.",
      });
    }
    if (trx.swipe.status == "completed") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This swipe has already been purchased.",
      });
    }

    // Uhh I think that's everything.
    // Do the thing
    await db
      .update(swipesTable)
      .set({ status: "completed" })
      .where(eq(swipesTable.id, trx.swipeId));
    await db
      .update(transactionsTable)
      .set({ status: "completed", amount: trx.swipe.price })
      .where(eq(transactionsTable.id, trx.id));
    // Delete other transactions (negotiating) for the same swipe
    await db
      .delete(transactionsTable)
      .where(
        and(
          not(eq(transactionsTable.id, trx.id)),
          eq(transactionsTable.swipeId, trx.swipeId),
        ),
      );
    // Send message
    /*
    const conversation = await db.query.conversationsTable.findFirst({
      where: or(
        and(
          eq(conversationsTable.buyerId, trx.buyerId),
          eq(conversationsTable.sellerId, trx.sellerId),
        ),
        and(
          eq(conversationsTable.sellerId, trx.buyerId),
          eq(conversationsTable.buyerId, trx.sellerId),
        ),
      ),
    });

    // System welcome message on auto-created conversation
    if (conversation) {
      await db.insert(messagesTable).values({
        content: "Purchase successful!",
        authorId: null,
        conversationId: conversation.id,
      });
    }
      */
  });

const getMyTransactions = protectedProcedure
  .output(TransactionWithSwipe.array())
  .query(async ({ ctx }) => {
    const { subject } = ctx;

    const txs = await db.query.transactionsTable.findMany({
      where: or(
        eq(transactionsTable.buyerId, subject.id),
        eq(transactionsTable.sellerId, subject.id),
      ),
      orderBy: (t, { desc }) => [desc(t.createdAt)],
      with: {
        swipe: true,
        conversation: true,
      },
    });

    // Restructure each transaction to match TransactionWithSwipe format
    const formatted = txs.map((tx) => {
      const { swipe, ...transaction } = tx;
      return {
        transaction,
        swipe,
      };
    });

    return TransactionWithSwipe.array().parse(formatted);
  });

const proposePrice = protectedProcedure
  .input(ProposePrice)
  .output(z.void())
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { transactionId, proposedPrice } = input;

    const trx = await db.query.transactionsTable.findFirst({
      where: eq(transactionsTable.id, transactionId),
      with: {
        swipe: true,
        conversation: true,
      },
    });

    if (!trx) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Transaction not found.",
      });
    }

    if (trx.buyerId !== subject.id) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only the buyer can propose a price.",
      });
    }

    if (trx.status === "completed") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This transaction has already been completed.",
      });
    }

    if (trx.swipe.status === "completed") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This swipe has already been purchased.",
      });
    }

    // Update the proposed price
    await db
      .update(transactionsTable)
      .set({ proposedPrice })
      .where(eq(transactionsTable.id, transactionId));

    // Send a system message about the proposal
    if (trx.conversationId) {
      const buyer = await db.query.profilesTable.findFirst({
        where: eq(profilesTable.id, trx.buyerId),
        columns: { displayName: true },
      });

      await db.insert(messagesTable).values({
        content: `${buyer?.displayName || "Buyer"} proposed a price of $${proposedPrice} for this swipe.`,
        authorId: null,
        conversationId: trx.conversationId,
      });
    }
  });

const acceptProposal = protectedProcedure
  .input(AcceptProposal)
  .output(z.void())
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { transactionId } = input;

    const trx = await db.query.transactionsTable.findFirst({
      where: eq(transactionsTable.id, transactionId),
      with: {
        swipe: true,
        conversation: true,
      },
    });

    if (!trx) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Transaction not found.",
      });
    }

    if (trx.sellerId !== subject.id) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only the seller can accept a proposal.",
      });
    }

    if (trx.status === "completed") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This transaction has already been completed.",
      });
    }

    if (trx.swipe.status === "completed") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This swipe has already been purchased.",
      });
    }

    if (!trx.proposedPrice) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "No price proposal to accept.",
      });
    }

    // Complete the transaction with the proposed price
    await db
      .update(transactionsTable)
      .set({
        status: "completed",
        amount: trx.proposedPrice,
      })
      .where(eq(transactionsTable.id, transactionId));

    // Mark the swipe as completed
    await db
      .update(swipesTable)
      .set({ status: "completed", updatedAt: new Date() })
      .where(eq(swipesTable.id, trx.swipeId));

    // Delete other transactions for the same swipe
    await db
      .delete(transactionsTable)
      .where(
        and(
          not(eq(transactionsTable.id, transactionId)),
          eq(transactionsTable.swipeId, trx.swipeId),
        ),
      );

    // Send a system message about the acceptance
    if (trx.conversationId) {
      const seller = await db.query.profilesTable.findFirst({
        where: eq(profilesTable.id, trx.sellerId),
        columns: { displayName: true },
      });
      const buyer = await db.query.profilesTable.findFirst({
        where: eq(profilesTable.id, trx.buyerId),
        columns: { displayName: true },
      });

      await db.insert(messagesTable).values({
        content: `${seller?.displayName || "Seller"} accepted ${buyer?.displayName || "buyer"}'s proposal of $${trx.proposedPrice}. Transaction completed!`,
        authorId: null,
        conversationId: trx.conversationId,
      });
    }
  });

const rejectProposal = protectedProcedure
  .input(AcceptProposal)
  .output(z.void())
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { transactionId } = input;

    const trx = await db.query.transactionsTable.findFirst({
      where: eq(transactionsTable.id, transactionId),
      with: {
        conversation: true,
      },
    });

    if (!trx) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Transaction not found.",
      });
    }

    if (trx.sellerId !== subject.id) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only the seller can decline a proposal.",
      });
    }

    if (trx.status === "completed") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This transaction has already been completed.",
      });
    }

    if (!trx.proposedPrice) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "No price proposal to decline.",
      });
    }

    const declinedPrice = trx.proposedPrice;

    await db
      .update(transactionsTable)
      .set({ proposedPrice: null })
      .where(eq(transactionsTable.id, transactionId));

    if (trx.conversationId) {
      const seller = await db.query.profilesTable.findFirst({
        where: eq(profilesTable.id, trx.sellerId),
        columns: { displayName: true },
      });
      const buyer = await db.query.profilesTable.findFirst({
        where: eq(profilesTable.id, trx.buyerId),
        columns: { displayName: true },
      });

      await db.insert(messagesTable).values({
        content: `${seller?.displayName || "Seller"} declined ${buyer?.displayName || "buyer"}'s proposal of $${declinedPrice}. Please submit a new offer to continue negotiating.`,
        authorId: null,
        conversationId: trx.conversationId,
      });
    }
  });

export const transactionsApiRouter = createTRPCRouter({
  createTransaction,
  getTransaction,
  getMyTransactions,
  completeNegotiation,
  proposePrice,
  acceptProposal,
  rejectProposal,
});

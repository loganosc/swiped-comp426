/**
 * tRPC APIs for working with swipe posts (buy/sell meal swipes).
 *
 * @author Lauren
 */

import { createTRPCRouter, protectedProcedure, publicProcedure } from "../trpc";
import { db } from "@/server/db";
import { swipesTable } from "@/server/db/schema";
import { and, eq, ne } from "drizzle-orm";
import { TRPCError } from "@trpc/server";

import { Swipe, SwipeListItem } from "@/server/models/responses";
import {
  NewSwipe,
  SwipeListFilters,
  SwipeStatusUpdate,
  SwipeIdentity,
  SwipePriceUpdate,
} from "@/server/models/inputs";

/** Get a single swipe by its ID. */
const getSwipe = publicProcedure
  .input(SwipeIdentity)
  .output(Swipe)
  .query(async ({ input }) => {
    const { swipeId } = input;

    const swipe = await db.query.swipesTable.findFirst({
      where: eq(swipesTable.id, swipeId),
    });

    if (!swipe) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "The swipe does not exist.",
      });
    }

    return Swipe.parse(swipe);
  });

/** List open swipes, optionally filtered by post type / dining hall. */
const listSwipes = publicProcedure
  .input(SwipeListFilters.optional())
  .output(SwipeListItem.array())
  .query(async ({ ctx, input }) => {
    const { subject } = ctx;

    const whereClauses = [eq(swipesTable.status, "open" as const)];

    if (input?.postType) {
      whereClauses.push(eq(swipesTable.postType, input.postType));
    }

    if (input?.diningHall) {
      whereClauses.push(eq(swipesTable.diningHall, input.diningHall));
    }

    const excludeSelf = input?.excludeSelf ?? true;
    if (excludeSelf && subject) {
      whereClauses.push(ne(swipesTable.swipeCreatorId, subject.id));
    }

    const whereCondition =
      whereClauses.length === 1 ? whereClauses[0] : and(...whereClauses);

    const swipes = await db.query.swipesTable.findMany({
      where: whereCondition,
      orderBy: (t, { asc }) => [asc(t.startTime)],
    });

    return SwipeListItem.array().parse(swipes);
  });

/** Creates a new swipe for the currently logged-in user. */
const createSwipe = protectedProcedure
  .input(NewSwipe) // now has startTime / endTime
  .output(Swipe)
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;

    const [swipe] = await db
      .insert(swipesTable)
      .values({
        // ⬇new fields instead of timeAvailable
        startTime: new Date(input.startTime),
        endTime: new Date(input.endTime),
        diningHall: input.diningHall,
        postType: input.postType,
        status: "open",
        notes: input.notes ?? null,
        price: input.price,
        swipeCreatorId: subject.id,
      })
      .returning();

    return Swipe.parse(swipe);
  });

/** Gets all swipes created by the current user. */
const getMySwipes = protectedProcedure
  .output(SwipeListItem.array())
  .query(async ({ ctx }) => {
    const { subject } = ctx;

    const swipes = await db.query.swipesTable.findMany({
      where: eq(swipesTable.swipeCreatorId, subject.id),
      orderBy: (t, { desc }) => [desc(t.createdAt)],
    });

    return SwipeListItem.array().parse(swipes);
  });

/** Updates the status of a swipe (only creator can update). */
const updateSwipeStatus = protectedProcedure
  .input(SwipeStatusUpdate)
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { swipeId, status } = input;

    const [existing] = await db
      .select()
      .from(swipesTable)
      .where(eq(swipesTable.id, swipeId));

    if (!existing) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "The swipe does not exist.",
      });
    }

    if (existing.swipeCreatorId !== subject.id) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You do not have permission to modify this swipe.",
      });
    }

    await db
      .update(swipesTable)
      .set({ status, updatedAt: new Date() })
      .where(eq(swipesTable.id, swipeId));
  });

// Updates the price of a swipe (only creator can update, swipe must not be completed).
const updateSwipePrice = protectedProcedure
  .input(SwipePriceUpdate)
  .mutation(async ({ ctx, input }) => {
    const { subject } = ctx;
    const { swipeId, price } = input;

    const [existing] = await db
      .select()
      .from(swipesTable)
      .where(eq(swipesTable.id, swipeId));

    if (!existing) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "The swipe does not exist.",
      });
    }

    if (existing.swipeCreatorId !== subject.id) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You do not have permission to modify this swipe.",
      });
    }

    if (existing.status == "completed") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You cannot modify a swipe that has already sold.",
      });
    }

    await db
      .update(swipesTable)
      .set({ price: `${price}`, updatedAt: new Date() })
      .where(eq(swipesTable.id, swipeId));
  });

/**
 * Router for all swipe-related APIs.
 */
export const swipesApiRouter = createTRPCRouter({
  getSwipe,
  listSwipes,
  createSwipe,
  getMySwipes,
  updateSwipeStatus,
  updateSwipePrice,
});

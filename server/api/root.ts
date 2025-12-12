/**
 * Configuration for the server-side tRPC API, including the primary API router.
 * Configuration of the server-side tRPC API.
 *
 * @author Ajay Gandecha <agandecha@unc.edu>
 * @license MIT
 * @see https://comp426-25f.github.io/
 */

import { createCallerFactory, createTRPCRouter } from "@/server/api/trpc";
import { swipesApiRouter } from "./routers/swipes";
import { messagesApiRouter } from "./routers/messages";
import { profilesApiRouter } from "./routers/profiles";
import { conversationsApiRouter } from "./routers/conversations";
import { transactionsApiRouter } from "./routers/transactions";
import { nutriAiRouter } from "./routers/nutri-ai";

// [NOTE]
// To expose a new API, add a new router here.

//NEEDS TO BE CHANGED BASED ON ROUTERS WE ADD!

/** Primary router for the API server. */
export const appRouter = createTRPCRouter({
  profiles: profilesApiRouter,
  swipes: swipesApiRouter,
  conversations: conversationsApiRouter,
  messages: messagesApiRouter,
  transactions: transactionsApiRouter,
  nutriAi: nutriAiRouter,
});

export type AppRouter = typeof appRouter;
export const createCaller = createCallerFactory(appRouter);

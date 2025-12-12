/**
 * This file defines the entire database schema - including all tables and relations.
 *
 * To configure the Supabase database using this schema as a guide, use the command:
 * ```
 * npx drizzle-kit push
 * ```
 *
 * @author Ajay Gandecha <agandecha@unc.edu>
 * @license MIT
 * @see https://comp426-25f.github.io/
 */

import {
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  numeric,
  pgEnum,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

// use enum types for type of swipe, and status of swipe
export const postTypeEnum = pgEnum("post_type", ["buy", "sell"]);
export const swipeStatusEnum = pgEnum("swipe_status", [
  "open",
  "pending",
  "completed",
  "cancelled",
]);

// profiles (id = TEXT)
export const profilesTable = pgTable("profiles", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
  username: text("username").notNull(),
  avatarUrl: text("avatar_url"),
});

// updated from time available to start time and end time
// swipes (id = UUID, creator = TEXT FK -> profiles.id)
export const swipesTable = pgTable("swipes", {
  id: uuid("id").defaultRandom().primaryKey(),
  startTime: timestamp("start_time").notNull().defaultNow(),
  endTime: timestamp("end_time").notNull(),
  diningHall: text("dining_hall_name").notNull(),
  postType: postTypeEnum("buy_or_sell").notNull(), // enum instead of text
  status: swipeStatusEnum("status").notNull(),
  notes: text("additional_notes"),
  // numeric for price
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  swipeCreatorId: text("swipe_creator_id").references(() => profilesTable.id, {
    onDelete: "set null", // explicit FK behavior
  }),
});

// conversations (id = UUID, buyer/seller = TEXT FK -> profiles.id)
export const conversationsTable = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    buyerId: text("buyer_id")
      .notNull()
      .references(() => profilesTable.id, { onDelete: "restrict" }),
    sellerId: text("seller_id")
      .notNull()
      .references(() => profilesTable.id, { onDelete: "restrict" }),
  },
  (t) => [
    uniqueIndex("conversations_unique_pair_uq").on(t.buyerId, t.sellerId),
    sql`ALTER TABLE "conversations" ADD CONSTRAINT conversations_participants_chk CHECK (buyer_id <> seller_id);`,
  ],
);

// messages (id = UUID, author = TEXT FK -> profiles.id, conversation = UUID FK -> conversations.id)
export const messagesTable = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    content: text("content"),
    authorId: text("author_id").references(() => profilesTable.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    attachmentUrl: text("attachment_url"),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversationsTable.id),
  },
  (table) => [
    index("content_search_index").using(
      "gin",
      sql`to_tsvector('english', ${table.content})`,
    ),
  ],
);

// conversation_read_status: tracks the last message each user has read in each conversation
export const conversationReadStatusTable = pgTable(
  "conversation_read_status",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversationsTable.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => profilesTable.id, { onDelete: "cascade" }),
    lastReadMessageId: uuid("last_read_message_id").references(
      () => messagesTable.id,
      { onDelete: "set null" },
    ),
    lastReadAt: timestamp("last_read_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("conversation_read_status_unique_uq").on(
      t.conversationId,
      t.userId,
    ),
  ],
);

// transactions (id = UUID, buyer/seller = TEXT FK -> profiles.id,
// swipe = UUID FK -> swipes.id, conversation = UUID FK -> conversations.id)

export const transactionStatusEnum = pgEnum("transaction_status", [
  "initiated", // clicked "buy", but not confirmed/payment not started
  "pending", // payment or card exchange in progress
  "completed", // successful
  "cancelled", // aborted
]);

// don't include direction because can be derived s.t.
// const type = tx.buyerId === currentUser.id ? "Purchase" : "Sold";

export const transactionsTable = pgTable(
  "transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    swipeId: uuid("swipe_id")
      .notNull()
      .references(() => swipesTable.id, { onDelete: "restrict" }),
    buyerId: text("buyer_id")
      .notNull()
      .references(() => profilesTable.id, { onDelete: "restrict" }),
    sellerId: text("seller_id")
      .notNull()
      .references(() => profilesTable.id, { onDelete: "restrict" }),
    conversationId: uuid("conversation_id").references(
      () => conversationsTable.id,
      { onDelete: "cascade" },
    ),
    amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
    proposedPrice: numeric("proposed_price", { precision: 10, scale: 2 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    status: transactionStatusEnum("status").notNull().default("initiated"),
  },
  (t) => [
    index("transactions_created_at_idx").on(t.createdAt),
    // one transaction row per swipe (represents its lifecycle)
    sql`ALTER TABLE "transactions" ADD CONSTRAINT transactions_participants_chk CHECK (buyer_id <> seller_id);`,
  ],
);

// relations
export const profilesRelations = relations(profilesTable, ({ many }) => ({
  swipes: many(swipesTable),
  messages: many(messagesTable),
  buyerConversations: many(conversationsTable, { relationName: "buyer" }),
  sellerConversations: many(conversationsTable, { relationName: "seller" }),
  transactionsAsBuyer: many(transactionsTable, { relationName: "buyer" }),
  transactionsAsSeller: many(transactionsTable, { relationName: "seller" }),
  conversationReadStatuses: many(conversationReadStatusTable),
}));

export const swipesRelations = relations(swipesTable, ({ one, many }) => ({
  creator: one(profilesTable, {
    fields: [swipesTable.swipeCreatorId],
    references: [profilesTable.id],
  }),
  transactions: many(transactionsTable),
}));

export const conversationsRelations = relations(
  conversationsTable,
  ({ one, many }) => ({
    buyer: one(profilesTable, {
      fields: [conversationsTable.buyerId],
      references: [profilesTable.id],
      relationName: "buyer",
    }),
    seller: one(profilesTable, {
      fields: [conversationsTable.sellerId],
      references: [profilesTable.id],
      relationName: "seller",
    }),
    messages: many(messagesTable),
    transactions: many(transactionsTable),
    readStatuses: many(conversationReadStatusTable),
  }),
);

export const messagesRelations = relations(messagesTable, ({ one }) => ({
  author: one(profilesTable, {
    fields: [messagesTable.authorId],
    references: [profilesTable.id],
  }),
  conversation: one(conversationsTable, {
    fields: [messagesTable.conversationId],
    references: [conversationsTable.id],
  }),
}));

export const conversationReadStatusRelations = relations(
  conversationReadStatusTable,
  ({ one }) => ({
    conversation: one(conversationsTable, {
      fields: [conversationReadStatusTable.conversationId],
      references: [conversationsTable.id],
    }),
    user: one(profilesTable, {
      fields: [conversationReadStatusTable.userId],
      references: [profilesTable.id],
    }),
    lastReadMessage: one(messagesTable, {
      fields: [conversationReadStatusTable.lastReadMessageId],
      references: [messagesTable.id],
    }),
  }),
);

export const transactionsRelations = relations(
  transactionsTable,
  ({ one }) => ({
    swipe: one(swipesTable, {
      fields: [transactionsTable.swipeId],
      references: [swipesTable.id],
    }),
    buyer: one(profilesTable, {
      fields: [transactionsTable.buyerId],
      references: [profilesTable.id],
      relationName: "buyer",
    }),
    seller: one(profilesTable, {
      fields: [transactionsTable.sellerId],
      references: [profilesTable.id],
      relationName: "seller",
    }),
    conversation: one(conversationsTable, {
      fields: [transactionsTable.conversationId],
      references: [conversationsTable.id],
    }),
  }),
);

# Design Document

> Written by: Lauren Meintzer, Clay Parr, Ryder Klein, and Logan Oscher for COMP 426: Modern Web Programming at UNC-Chapel Hill.
> ![Logo](../public/f01-screenshots/SWIPEDLOGO.png)

## Feature Plan

### Feature 1: Account Management

Description: Create an account with email/password, set a display name and username, and optionally upload a profile photo. Manage theme preferences and log out from the settings page.

Purpose: Provide authenticated access to buying, selling, chatting, and tracking transactions, while letting users personalize their profile.

How to use:
- Sign up with email + password, then add your display name/username during onboarding; avatar upload is optional at signup or later.
- Open Settings to change your theme (light/dark/system) and upload or replace your profile photo.
- Use Settings → Log out to end the session; Supabase handles authentication for all subsequent requests.

Technical Notes: Supabase Auth stores credentials; profile metadata (displayName, username, avatarUrl) lives in the `profiles` table. No PID collection or paid “Pro” tier exists.

### Feature 2: Sell Meal Swipe

Description: Enables users with extra meal swipes to list them for sale at a chosen price. Listings appear in the marketplace for buyers to purchase or negotiate.

Purpose: Let students monetize extra swipes and connect directly with interested buyers.

How to use:
- From Sell → Create Listing, choose a dining hall, set start/end availability, enter your asking price, and add optional notes.
- Manage your active listings in the “Your Active Listings” table; remove one to stop offering it.
- Respond to incoming buy requests via the “Buy Requests” table by opening a chat to negotiate.

Technical Notes: Each listing is a `swipes` row with `postType="sell"` and `status="open"`. Sellers can cancel (status `cancelled`). There is no automatic matching—buyers choose to purchase or start a chat.

### Feature 3: Buy Meal Swipe

Description: Lets students browse all active sell listings, purchase at the listed price, or negotiate terms directly with the seller.

Purpose: Provide a simple, self-service way to find and buy a swipe that fits the desired time and dining hall.

How to use:
- On Buy, browse available sell listings; click Purchase to pay the listed price or Negotiate to open a chat with the seller.
- Use chat to settle on a different price if needed; once agreed, complete the purchase so it appears in your dashboard.
- Sellers can also respond to buy requests (postType “buy”) from the Sell page if any have been created by other users.

Technical Notes: Purchases and negotiations create `transactions` rows tied to the chosen swipe; status moves through `initiated → pending → completed` (or `cancelled`). Buy-request listings, when present, are `postType="buy"` swipes and surface to sellers in “Buy Requests.”

### Feature 4: Live Chat

Description: Real-time messaging space where buyers and sellers coordinate exchanges and negotiate prices for a specific swipe.

Purpose: Keep negotiations and meet-up details in one thread per pair of users.

How to use:
- Start a conversation from a listing (Buy → Negotiate or Sell → Buy Requests). Conversations live on the Chat page.
- Send messages instantly; delete your own messages if needed. Unread counts update automatically.
- Negotiate price in-thread: buyers can propose, sellers can accept or reject, and status updates reflect in the conversation.

Technical Notes: Supabase Realtime (broadcast + Postgres changes) powers live updates; conversations are 1:1 between buyer/seller and tied to a swipe. No presence bubbles; state is driven by unread counts and message inserts.

### Feature 5: AI Nutrition Planner

Description: Conversational tool that recommends healthy meal options based on foods available in Lenoir and Chase. Users can ask for nutritional details, meal ideas, and guidance aligned with their dietary goals.

Purpose: Help students make informed dining decisions, understand macros, and explore healthier options available on campus.

How to use:
- Open the NutriAI chat, ask questions about available foods, and state goals or dietary constraints.
- Follow up with clarifying questions; each response appears instantly in the thread.
- Keep prompts nutrition-only; the model refuses unrelated requests by design.

Technical Notes: Uses the OpenAI API for nutrition-focused responses. Results appear instantly using Supabase Realtime inserts, which only broadcast the AI’s message to the user who requested it. Prompt engineering ensures responses stay strictly within nutrition and do not answer unrelated topics (e.g., homework or academic questions).

### Feature 6: Meal Swipe Match

Description: Dashboard and transaction tracking that summarize purchases, sales, and swipe listings over time.

Purpose: Give users visibility into their history (money spent/earned, recent swipes, and weekly activity).

How to use:
- From the Dashboard, review the “My Swipes” balance card, the activity chart, and tables for all transactions, purchases, and sales.
- Each purchase or sale is recorded when you buy directly or complete a negotiated deal; use the tables to see time, dining hall, type, and amount.
- Cancel listings from Sell or close deals in Chat to keep your dashboard up to date.

Technical Notes: Transactions are stored in `transactions` with a link to the related swipe; dashboard queries join swipes + transactions to compute totals and weekly aggregates. No automatic matching—entries come from user-initiated purchases or negotiations.

## Backend Database Schema

![Database Schema](../public/f01-screenshots/screenshot-schema.png)

#### DB Tables/Relations: Data is split into six logical tables:

- Profiles (users: displayName, username, avatarUrl)
- Swipes (buy/sell posts with time window, hall, price, status)
- Conversations (1:1 threads tied to a swipe, buyer_id, seller_id)
- Messages (chat content with optional attachment)
- Conversation Read Status (per-user unread tracking)
- Transactions (purchases/sales, amount, proposedPrice, status)

Relations enforce clear one-to-many links (profiles → swipes/messages/transactions) and keep conversations unique to a buyer–seller pair.

#### Enums for business logic:

`postTypeEnum` (`buy` | `sell`), `swipeStatusEnum` (`open` | `pending` | `completed` | `cancelled`), and `transactionStatusEnum` (`initiated` | `pending` | `completed` | `cancelled`) gate valid state transitions.

#### Data integrity constraints:

- Unique index on conversations `(buyer_id, seller_id)` with a CHECK to prevent self-conversations.
- Transactions and conversations enforce buyer ≠ seller.
- Conversation read status is unique per (conversation_id, user_id).
- Foreign key delete rules cascade or restrict to preserve history.

#### Search performance:

`content_search_index` GIN index on `messages.content` (`to_tsvector('english', content)`) enables fast keyword search across chat history.

## High-Fidelity Prototype

![Dashboard](../public/f01-screenshots/Dashboard.png)
![Transactions](../public/f01-screenshots/Transactions.png)
![Purchases](../public/f01-screenshots/Purchases.png)
![Listings](../public/f01-screenshots/Listings.png)
![NutriAI](../public/f01-screenshots/NutriAI.png)

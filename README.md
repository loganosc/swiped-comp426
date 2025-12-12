[![Review Assignment Due Date](https://classroom.github.com/assets/deadline-readme-button-22041afd0340ce965d47ae6ef1cefeee28c7c493a6346c4f15d667ab976d596c.svg)](https://classroom.github.com/a/AwXt-p7h)

# Swiped UNC

> Buy and sell UNC dining swipes with live chat, an AI nutrition planner, and a dashboard to track every meal. Built for COMP 426 by Lauren Meintzer, Logan Oscher, Clay Parr, and Ryder Klein.

![TypeScript](https://img.shields.io/badge/-TypeScript-05122A?style=flat&logo=typescript)
![Next.js](https://img.shields.io/badge/-Next.js-05122A?style=flat&logo=nextdotjs)
![Shadcn/ui](https://img.shields.io/badge/-Shadcn_UI-05122A?style=flat&logo=shadcnui)
![Tailwind](https://img.shields.io/badge/-Tailwind-05122A?style=flat&logo=tailwindcss)
![Supabase](https://img.shields.io/badge/-Supabase-05122A?style=flat&logo=supabase)
![Drizzle](https://img.shields.io/badge/-Drizzle-05122A?style=flat&logo=drizzle)
![tRPC](https://img.shields.io/badge/-tRPC-05122A?style=flat&logo=trpc)

Swiped UNC is a full-stack web app that lets Carolina students list, buy, and track meal swipes. Real-time chat keeps negotiations in one place, while the NutriAI assistant suggests healthy options at Lenoir and Chase.

## Quick Links

- Live UI previews: `public/f04/dashboard.png`, `sell.png`, `chat.png`, `signup.png`
- Design/architecture notes: `docs/DESIGN.md`

## Screenshots

![Dashboard](public/f04/dashboard.png)
![Sell Flow](public/f04/sell.png)
![Chat](public/f04/chat.png)
![Signup](public/f04/signup.png)

## Features

- **Account management:** Supabase Auth handles sign-up/login; users set a display name, username, avatar, theme preference, and can log out from Settings.
- **Marketplace to sell swipes:** Create sell listings with dining hall, availability window, price, and notes; manage active listings and cancel anytime.
- **Buy and negotiate:** Browse active sell listings, purchase at asking price, or start a negotiation thread to propose a new deal.
- **Live chat:** One-to-one chat per listing powered by Supabase Realtime; unread counts update instantly and messages can be deleted by the sender.
- **NutriAI assistant:** OpenAI-backed chat focused on UNC dining options; prompt guards keep replies nutrition-only.
- **Dashboard and history:** Track purchases, sales, and transactions with weekly activity, balance, and tables for quick auditing.

## Tech Stack

- Next.js 15 + TypeScript with tRPC for type-safe API calls
- Supabase (Auth, Realtime, Postgres) with Drizzle ORM for schema and queries
- Tailwind + shadcn/ui for styling; Recharts for dashboard visualizations
- OpenAI API for the nutrition planner; Cheerio/TSX script to scrape CDS menus

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy envs and fill in secrets:
   ```bash
   cp .env.example .env.local
   # OPENAI_KEY, DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
   ```
3. Run the app:
   ```bash
   npm run dev
   ```
4. Lint before pushing:
   ```bash
   npm run lint
   ```

## Environment Variables

- `OPENAI_KEY` — API key for NutriAI responses.
- `DATABASE_URL` — Postgres connection string for Drizzle + Supabase (used for local tooling/seeding).
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase anon/public client key.

Keep populated env files out of version control. The example file documents the required keys only.

## Useful Scripts

- `npm run dev` — Start Next.js locally.
- `npm run build` / `npm start` — Production build and serve.
- `npm run lint` — Run eslint across the repo.
- `npm run scrape-cds-menu` — Scrape the campus dining site and refresh menu data (writes to `data/`).

## Project Structure

- `pages/` — Next.js routes for dashboard, buy/sell, chat, settings, auth.
- `components/` — Reusable UI (cards, charts, tables, chat UI, logos).
- `lib/` — Supabase client, Drizzle schema, tRPC router, utilities.
- `data/` — Menu data ingested by the NutriAI assistant.
- `server/` — API/server-side helpers for Supabase and tRPC.
- `scripts/` — Utility scripts such as CDS menu scraping.
- `public/f04/` — Static assets and design screenshots.
- `docs/` — Design document and database diagram reference.

## How It Works

- Users authenticate with Supabase; profile metadata lives in the `profiles` table.
- Swipe listings (`swipes` table) store buy/sell posts with price, hall, availability, and status.
- Conversations/messages (`conversations`, `messages`, `conversation_read_status`) power live chat with Supabase Realtime.
- Transactions record purchases/negotiations and feed the dashboard aggregations.
- NutriAI uses OpenAI plus scraped CDS menu data to answer nutrition-only questions about current offerings.

## Notes for Reviewers

- Tested primarily on Node 20+. If you hit install issues on other Node versions, upgrade before retrying.
- Payment happens off-platform; prices are stored for tracking only.

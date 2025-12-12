/**
 * Sidebar Navigation Component
 * Persistent sidebar with navigation links for the app.
 * Mobile-responsive with hamburger menu on small screens.
 */

import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import Image from "next/image";
import {
  LayoutDashboard,
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Menu,
  X,
  MessageSquare,
} from "lucide-react";
import { api } from "@/utils/trpc/api";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function Sidebar() {
  const router = useRouter();
  const [transactionsOpen, setTransactionsOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { data: profile } = api.profiles.getMyProfile.useQuery();
  const { data: unreadCounts } = api.conversations.getUnreadCounts.useQuery(
    undefined,
    { refetchInterval: 5000 }, // Refetch every 5 seconds for realtime updates
  );

  // Calculate total unread messages
  const totalUnread =
    unreadCounts?.reduce((sum, conv) => sum + conv.unreadCount, 0) || 0;

  const isActive = (path: string) => router.pathname === path;

  const mainItemClass = (active: boolean) =>
    [
      "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-bold transition-colors",
      active
        ? "bg-white/20 text-white shadow-sm"
        : "text-white/80 hover:bg-white/10 hover:text-white",
    ].join(" ");

  const subItemClass = (active: boolean) =>
    [
      "block rounded-2xl px-3 py-2 text-sm font-bold transition-colors",
      active
        ? "bg-white/20 text-white shadow-sm"
        : "text-white/80 hover:bg-white/10 hover:text-white",
    ].join(" ");

  return (
    <>
      {/* Mobile menu button */}
      <button
        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        className="bg-sidebar-primary fixed top-4 left-4 z-50 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg lg:hidden"
        aria-label="Toggle menu"
      >
        {mobileMenuOpen ? (
          <X className="h-6 w-6" />
        ) : (
          <Menu className="h-6 w-6" />
        )}
      </button>

      {/* Overlay for mobile */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`sidebar-gradient text-sidebar-foreground fixed inset-y-0 left-0 z-40 flex h-screen w-64 transform flex-col border-r transition-transform duration-300 ease-in-out lg:static ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"} `}
      >
        {/* Logo header */}
        <div className="justify-left bg-sidebar-primary flex items-center border-b border-white/10 p-5 pl-8">
          <Image
            src="/f01-screenshots/SWIPED-v2.svg"
            alt="Swiped Logo"
            width={120}
            height={50}
            className="object-contain"
          />
        </div>

        {/* Navigation links */}
        <nav className="flex-1 space-y-2 px-4 py-5">
          {/* Dashboard */}
          <Link
            href="/"
            className={mainItemClass(isActive("/"))}
            onClick={() => setMobileMenuOpen(false)}
          >
            <LayoutDashboard className="h-5 w-5" />
            <span>Dashboard</span>
          </Link>

          {/* Transactions with submenu */}
          <div className="space-y-1">
            <button
              onClick={() => setTransactionsOpen((open) => !open)}
              className={mainItemClass(isActive("/buy") || isActive("/sell"))}
            >
              <div className="flex items-center gap-3">
                <ArrowLeftRight className="h-5 w-5" />
                <span>Transactions</span>
              </div>
              {transactionsOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>

            {transactionsOpen && (
              <div className="mt-1 ml-7 space-y-1">
                <Link
                  href="/buy"
                  className={subItemClass(isActive("/buy"))}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Buy
                </Link>
                <Link
                  href="/sell"
                  className={subItemClass(isActive("/sell"))}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Sell
                </Link>
              </div>
            )}
          </div>

          {/* NutriAI */}
          <Link
            href="/nutriai"
            className={mainItemClass(isActive("/nutriai"))}
            onClick={() => setMobileMenuOpen(false)}
          >
            <Sparkles className="h-5 w-5" />
            <span>NutriAI</span>
          </Link>

          {/* Chat */}
          <Link
            href="/chat"
            className={mainItemClass(isActive("/chat"))}
            onClick={() => setMobileMenuOpen(false)}
          >
            <MessageSquare className="h-5 w-5" />
            <span>Messages</span>
            {totalUnread > 0 && (
              <span className="bg-background text-foreground ml-auto flex h-5 min-w-5 items-center justify-center rounded-2xl border border-border px-1.5 text-xs font-bold">
                {totalUnread > 99 ? "99+" : totalUnread}
              </span>
            )}
          </Link>
        </nav>

        {/* User profile bottom section */}
        <div className="border-t border-white/10 px-4 py-4">
          <Link
            href="/settings"
            className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors hover:bg-white/10"
            onClick={() => setMobileMenuOpen(false)}
          >
            <Avatar className="h-10 w-10">
              <AvatarImage
                src={profile?.avatarUrl || undefined}
                alt={profile?.displayName || profile?.username || "User avatar"}
              />
              <AvatarFallback className="bg-white/10 text-white">
                {(profile?.displayName || profile?.username || "U")
                  .slice(0, 2)
                  .toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 overflow-hidden">
              <p className="truncate text-sm font-semibold text-white">
                {profile?.displayName || "Loading..."}
              </p>
              <p className="truncate text-xs text-white/70">
                @{profile?.username || "..."}
              </p>
            </div>
          </Link>
        </div>
      </div>
    </>
  );
}

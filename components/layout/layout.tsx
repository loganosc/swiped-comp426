/**
 * Main Layout Component with Sidebar
 * Wraps pages with persistent sidebar navigation
 * Mobile-responsive with proper spacing
 */

import { ReactNode } from "react";
import { Sidebar } from "./sidebar";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto lg:ml-0">
        <div className="px-4 pt-16 pb-8 sm:px-6 lg:px-8 lg:pt-0">
          {children}
        </div>
      </main>
    </div>
  );
}

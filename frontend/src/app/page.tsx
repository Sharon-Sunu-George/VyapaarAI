"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  PlusCircle,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { MemorySection } from "@/components/MemorySection";
import { OrderWorkflow } from "@/components/OrderWorkflow";
import { OrdersSection } from "@/components/OrdersSection";
import { cn } from "@/lib/format";
import type { LedgerFilter, WorkspaceTab } from "@/types/vyapaar";

const NAV_ITEMS: {
  id: WorkspaceTab;
  label: string;
  icon: typeof PlusCircle;
}[] = [
  { id: "new-order", label: "New Order", icon: PlusCircle },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "memory", label: "Memory", icon: BookOpen },
];

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("new-order");
  const [ordersFilter, setOrdersFilter] = useState<LedgerFilter>("all");
  const [refreshKey, setRefreshKey] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  function navigate(tab: WorkspaceTab, filter?: LedgerFilter) {
    setActiveTab(tab);
    if (tab === "orders" && filter) {
      setOrdersFilter(filter);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function handleConfirmed() {
    setRefreshKey((key) => key + 1);
    setToastMessage("Order saved to your ledger.");
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:ring-2 focus:ring-primary"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-card">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate("new-order")}
            className="flex h-11 items-center gap-2.5 rounded-lg pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <BrandMark className="h-8 w-8 shrink-0 text-primary" />
            <span className="text-left leading-none">
              <span className="block text-[15px] font-semibold tracking-tight text-foreground">
                VyapaarAI
              </span>
              <span className="mt-1 block text-[11px] leading-none text-muted-foreground">
                Kirana order book
              </span>
            </span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden h-14 items-center gap-0.5 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative inline-flex h-14 items-center gap-2 px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                    isActive
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-x-2.5 bottom-0 h-0.5 rounded-full bg-primary transition-opacity",
                      isActive ? "opacity-100" : "opacity-0",
                    )}
                  />
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 sm:px-6 md:pb-12"
      >
        {activeTab === "new-order" ? (
          <OrderWorkflow
            refreshKey={refreshKey}
            onNavigate={navigate}
            onConfirmed={handleConfirmed}
          />
        ) : null}

        {activeTab === "orders" ? (
          <OrdersSection
            refreshKey={refreshKey}
            filter={ordersFilter}
            onFilterChange={setOrdersFilter}
            onNavigate={navigate}
          />
        ) : null}

        {activeTab === "memory" ? (
          <MemorySection refreshKey={refreshKey} onNavigate={navigate} />
        ) : null}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid grid-cols-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                  isActive
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-6 top-0 h-0.5 rounded-full bg-primary transition-opacity",
                    isActive ? "opacity-100" : "opacity-0",
                  )}
                />
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed inset-x-4 bottom-24 z-50 mx-auto max-w-sm md:inset-x-auto md:bottom-6 md:right-6 md:mx-0"
      >
        {toastMessage ? (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-3 text-sm font-medium text-foreground shadow-lg animate-fade-in">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-success"
              aria-hidden="true"
            />
            <span>{toastMessage}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

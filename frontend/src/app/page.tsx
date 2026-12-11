"use client";

import { useState } from "react";
import { BookOpen, ClipboardList, PlusCircle, Store } from "lucide-react";
import {
  KpiBentoStrip,
  MerchantMemorySection,
  OrderLedgerSection,
} from "@/components/DashboardSections";
import { OrderWorkflow } from "@/components/OrderWorkflow";

type WorkspaceTab = "capture" | "ledger" | "memory";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("capture");
  const [refreshKey, setRefreshKey] = useState(0);

  const navItems: {
    id: WorkspaceTab;
    label: string;
    icon: typeof PlusCircle;
  }[] = [
    { id: "capture", label: "Capture & Review", icon: PlusCircle },
    { id: "ledger", label: "Order Ledger", icon: ClipboardList },
    { id: "memory", label: "Merchant Memory", icon: BookOpen },
  ];

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-10">
      {/* Sticky Desktop / Tablet Top Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white">
              <Store className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-heading text-lg font-bold leading-tight text-foreground">
                VyapaarAI
              </h1>
              <p className="text-[11px] font-medium text-muted-foreground">
                Bazaar Ledger
              </p>
            </div>
          </div>

          <nav
            aria-label="Primary workspace navigation"
            className="hidden md:flex items-center gap-1 rounded-lg border border-border bg-muted p-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    isActive
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {activeTab === "capture" && (
          <>
            <KpiBentoStrip
              refreshKey={refreshKey}
              onNavigate={(tab) => setActiveTab(tab)}
            />
            <OrderWorkflow
              onConfirmed={() => setRefreshKey((key) => key + 1)}
            />
          </>
        )}

        {activeTab === "ledger" && (
          <OrderLedgerSection refreshKey={refreshKey} />
        )}

        {activeTab === "memory" && (
          <MerchantMemorySection refreshKey={refreshKey} />
        )}
      </main>

      {/* Sticky Mobile Bottom Navigation (< 768px) */}
      <nav
        aria-label="Mobile workspace navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-card md:hidden"
      >
        <div className="grid grid-cols-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isActive ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label.split(" ")[0]}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>

  );
}

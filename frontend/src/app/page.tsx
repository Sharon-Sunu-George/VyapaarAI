"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  LayoutGrid,
  PlusCircle,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { BentoDashboard } from "@/components/BentoDashboard";
import { BrandMark } from "@/components/BrandMark";
import { InventoryMemoryView } from "@/components/InventoryMemoryView";
import { KhataLedgerView } from "@/components/KhataLedgerView";
import { OrderCaptureWorkspace } from "@/components/OrderCaptureWorkspace";
import { OrdersHistoryView } from "@/components/OrdersHistoryView";
import {
  PrintSlipModal,
  type PrintSlipData,
} from "@/components/PrintSlipModal";
import { api } from "@/lib/api";
import type { Order, WorkspaceTab } from "@/types/vyapaar";

const NAV_ITEMS: {
  id: WorkspaceTab;
  label: string;
  icon: typeof PlusCircle;
}[] = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "new-order", label: "New Order", icon: PlusCircle },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "inventory", label: "Inventory & Memory", icon: BookOpen },
  { id: "khata", label: "Khata", icon: Users },
];

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [inventorySubTab, setInventorySubTab] = useState<"catalog" | "memory">(
    "catalog"
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmedSlip, setConfirmedSlip] = useState<PrintSlipData | null>(
    null
  );
  const [resumeOrder, setResumeOrder] = useState<Order | null>(null);
  const [isBackendOnline, setIsBackendOnline] = useState<boolean | null>(null);
  const [isCustomModelLive, setIsCustomModelLive] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const check = () => {
      api.checkHealthStatus().then(({ online, customModelLive }) => {
        if (active) {
          setIsBackendOnline(online);
          setIsCustomModelLive(customModelLive);
        }
      });
    };
    check();
    const interval = window.setInterval(check, 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [refreshKey]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  function navigate(tab: WorkspaceTab) {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function handleConfirmed(msg: string, slip?: PrintSlipData) {
    setRefreshKey((key) => key + 1);
    setToastMessage(msg);
    setResumeOrder(null);
    if (slip) {
      setConfirmedSlip(slip);
    } else {
      navigate("overview");
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:ring-2 focus:ring-primary"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate("overview")}
            className="flex h-11 items-center gap-2.5 rounded-lg pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <BrandMark className="h-8 w-8 shrink-0 text-primary" />
            <span className="text-left leading-none">
              <span className="block text-[15px] font-bold tracking-tight text-foreground">
                VyapaarAI
              </span>
              <span className="mt-1 block text-[11px] font-medium leading-none text-muted-foreground">
                Bazaar Ledger
              </span>
            </span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-xl bg-muted/80 p-1 md:flex"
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
                  className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    isActive
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${isActive ? "text-primary" : ""}`}
                    aria-hidden="true"
                  />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {isBackendOnline !== null && (
              <>
                <span
                  title={
                    !isBackendOnline
                      ? "Backend offline — using local browser storage"
                      : isCustomModelLive
                      ? "Synced — hosted custom model is live"
                      : "Synced — hosted custom model offline (using fallback AI)"
                  }
                  aria-label={
                    !isBackendOnline
                      ? "Backend offline"
                      : isCustomModelLive
                      ? "Hosted custom model is live"
                      : "Hosted custom model offline, using fallback AI"
                  }
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    !isBackendOnline
                      ? "bg-red-500"
                      : isCustomModelLive
                      ? "bg-emerald-500"
                      : "bg-amber-400"
                  }`}
                />
                <span
                  title={
                    isBackendOnline
                      ? "Connected to VyapaarAI backend"
                      : "Backend unreachable — using local browser storage"
                  }
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium ${
                    isBackendOnline
                      ? "border-border bg-success-bg text-success"
                      : "border-border bg-warning-bg text-warning"
                  }`}
                >
                  {isBackendOnline ? (
                    <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{isBackendOnline ? "Synced" : "Offline"}</span>
                </span>
              </>
            )}
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 sm:px-6 md:pb-12"
      >
        <div className={activeTab === "overview" ? "block" : "hidden"}>
          <BentoDashboard
            refreshKey={refreshKey}
            onNavigate={(tab) => {
              if (tab === "inventory") setInventorySubTab("catalog");
              navigate(tab);
            }}
            onOpenMemory={() => {
              setInventorySubTab("memory");
              navigate("inventory");
            }}
            onToast={setToastMessage}
          />
        </div>
        <div className={activeTab === "new-order" ? "block" : "hidden"}>
          <OrderCaptureWorkspace
            isActive={activeTab === "new-order"}
            onConfirmed={handleConfirmed}
            onToast={setToastMessage}
            initialOrder={resumeOrder}
            onClearInitialOrder={() => setResumeOrder(null)}
          />
        </div>
        <div className={activeTab === "orders" ? "block" : "hidden"}>
          <OrdersHistoryView
            refreshKey={refreshKey}
            onToast={setToastMessage}
            onResumeOrder={(order) => {
              setResumeOrder(order);
              navigate("new-order");
            }}
          />
        </div>
        <div className={activeTab === "inventory" ? "block" : "hidden"}>
          <InventoryMemoryView
            refreshKey={refreshKey}
            onToast={setToastMessage}
            initialSubTab={inventorySubTab}
          />
        </div>
        <div className={activeTab === "khata" ? "block" : "hidden"}>
          <KhataLedgerView
            refreshKey={refreshKey}
            onToast={setToastMessage}
          />
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-card md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium ${
                isActive ? "text-primary" : "text-muted-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.id === "inventory" ? "Inventory" : item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Post-Confirmation Receipt Modal */}
      {confirmedSlip && (
        <PrintSlipModal
          slip={confirmedSlip}
          onClose={() => setConfirmedSlip(null)}
          onNewOrder={() => {
            setConfirmedSlip(null);
            navigate("new-order");
          }}
          onGoToOverview={() => {
            setConfirmedSlip(null);
            navigate("overview");
          }}
        />
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-50 flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-sm font-medium text-foreground shadow-lg md:bottom-6"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

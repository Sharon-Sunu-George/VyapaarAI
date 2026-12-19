"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Brain,
  CheckCircle2,
  Database,
  IndianRupee,
  Package,
  PlusCircle,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api";
import type { DashboardInsights, WorkspaceTab } from "@/types/vyapaar";

interface BentoDashboardProps {
  refreshKey: number;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenMemory?: () => void;
  onToast: (msg: string) => void;
}

export function BentoDashboard({
  refreshKey,
  onNavigate,
  onOpenMemory,
  onToast,
}: BentoDashboardProps) {
  const [data, setData] = useState<DashboardInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function load(showToast = false) {
    if (showToast) setRefreshing(true);
    else setLoading(true);
    try {
      const [res] = await Promise.all([
        api.getDashboardInsights(),
        showToast
          ? new Promise((resolve) => setTimeout(resolve, 500))
          : Promise.resolve(),
      ]);
      setData(res);
      if (showToast) {
        onToast("Dashboard synced & refreshed");
      }
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Failed to load dashboard."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  async function handleSeed() {
    setSeeding(true);
    try {
      const res = await api.seedDatabase();
      onToast(res.message);
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to seed data.");
    } finally {
      setSeeding(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="h-40 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-xl border border-border bg-card p-5"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-60 animate-pulse rounded-xl border border-border bg-card p-5" />
          <div className="h-60 animate-pulse rounded-xl border border-border bg-card p-5" />
        </div>
      </div>
    );
  }

  const insights = data;
  const totalRev = insights?.today_revenue ?? 0;
  const cash = insights?.payment_split.cash ?? 0;
  const upi = insights?.payment_split.upi ?? 0;
  const udhaar = insights?.payment_split.udhaar ?? 0;
  const splitTotal = cash + upi + udhaar;
  const hasPayments = splitTotal > 0;

  const cashPct = hasPayments ? Math.round((cash / splitTotal) * 100) : 0;
  const upiPct = hasPayments ? Math.round((upi / splitTotal) * 100) : 0;
  const udhaarPct = hasPayments ? Math.max(0, 100 - cashPct - upiPct) : 0;

  const aliasesCount = insights?.total_aliases_count ?? 0;
  const hasAiData = aliasesCount > 0;
  const autoMatchRate = hasAiData ? (insights?.auto_match_rate ?? 0) : 0;

  const maxSkuRev =
    insights?.top_moving_skus.reduce((m, s) => Math.max(m, s.revenue), 0) || 1;
  const isReturningUser = false;
  const pendingReviews = insights?.pending_reviews_count ?? 0;

  return (
    <div className="space-y-6 animate-fade-in">
      {pendingReviews > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-warning-bg px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5 text-warning">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-medium">
              {pendingReviews} pending{" "}
              {pendingReviews === 1 ? "order" : "orders"} waiting for review.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("orders")}
            className="min-h-[36px] rounded-lg bg-card px-3 text-xs font-semibold text-foreground shadow-sm hover:bg-muted"
          >
            Review Now
          </button>
        </div>
      )}

      {/* Hero Command Banner (Full for first-run, compact for returning) */}
      {isReturningUser ? (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Counter Overview
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Live sales, Khata credit, stock alerts, and Merchant Memory.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("new-order")}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-hover"
            >
              <PlusCircle className="h-4 w-4" />
              New Order
            </button>
            <button
              type="button"
              onClick={() => load(true)}
              disabled={refreshing}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-background text-foreground transition-colors hover:bg-muted disabled:opacity-60"
              title="Refresh Dashboard"
              aria-label="Refresh Dashboard"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </section>
      ) : (
        <section className="relative overflow-hidden rounded-2xl border border-[#286342] bg-gradient-to-br from-[#347A55] via-[#286342] to-[#1d4a31] p-6 text-white shadow-sm sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl"
        />
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-emerald-100 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              Bazaar Ledger · AI Merchant Memory
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Smart Kirana Billing, Powered by Memory.
            </h1>
            <p className="text-sm leading-relaxed text-emerald-100/90">
              Convert Hinglish WhatsApp orders and handwritten parchi photos into
              verified bills, live stock updates, and Khata records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("new-order")}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-[#105638] shadow-sm transition-all hover:bg-emerald-50 active:scale-[0.99]"
            >
              <PlusCircle className="h-4 w-4" />
              New Order
            </button>
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20 disabled:opacity-50"
            >
              <Database className="h-4 w-4" />
              {seeding ? "Seeding..." : "Load Sample Data"}
            </button>
            <button
              type="button"
              onClick={() => load(true)}
              disabled={refreshing}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20 disabled:opacity-60"
              title="Refresh Dashboard"
              aria-label="Refresh Dashboard"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>
        </section>
      )}

      {/* Top 4 Bento KPI Tiles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-elevated flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Confirmed Sales
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-primary">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            ₹{totalRev.toLocaleString("en-IN")}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              {totalRev > 0 ? "Confirmed counter sales" : "No sales recorded yet"}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("khata")}
          className="card-elevated card-elevated-interactive flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total Udhaar
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            ₹{(insights?.total_udhaar_outstanding ?? 0).toLocaleString("en-IN")}
          </div>
          <div className="mt-2 text-xs text-muted-foreground">
            Tap to manage Khata credit
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventory")}
          className="card-elevated card-elevated-interactive flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Low Stock Alerts
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                (insights?.low_stock_count ?? 0) > 0
                  ? "bg-amber-50 text-amber-700"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {insights?.low_stock_count ?? 0}
          </div>
          <div className="mt-2 text-xs text-muted-foreground">
            {(insights?.low_stock_count ?? 0) > 0
              ? "SKUs need restocking"
              : "All SKUs above threshold"}
          </div>
        </button>

        <button
          type="button"
          onClick={() => (onOpenMemory ? onOpenMemory() : onNavigate("inventory"))}
          className="card-elevated card-elevated-interactive rounded-xl border border-border bg-card p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              AI Auto-Match
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Brain className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
              {hasAiData ? `${autoMatchRate}%` : "Ready"}
            </span>
            <span className="rounded-full bg-emerald-100/80 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
              Memory
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${Math.min(100, autoMatchRate)}%` }}
            />
          </div>
          <div className="mt-1.5 text-xs tabular-nums text-muted-foreground">
            {hasAiData
              ? `${aliasesCount} learned merchant aliases`
              : "0 aliases yet — confirm orders to train"}
          </div>
        </button>
      </div>

      {/* Payment Mode Split Visualization */}
      <div className="card-elevated rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-foreground">
              <BarChart3 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Payment Mode Breakdown
              </h2>
              <p className="text-xs text-muted-foreground">
                Live split across Cash, UPI, and Khata Udhaar
              </p>
            </div>
          </div>

          {hasPayments && (
            <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                Cash ₹{cash.toLocaleString("en-IN")} ({cashPct}%)
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
                UPI ₹{upi.toLocaleString("en-IN")} ({upiPct}%)
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Udhaar ₹{udhaar.toLocaleString("en-IN")} ({udhaarPct}%)
              </span>
            </div>
          )}
        </div>

        {hasPayments ? (
          <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-muted">
            {cashPct > 0 && (
              <div
                className="bg-emerald-600 transition-all duration-500"
                style={{ width: `${cashPct}%` }}
              />
            )}
            {upiPct > 0 && (
              <div
                className="bg-sky-600 transition-all duration-500"
                style={{ width: `${upiPct}%` }}
              />
            )}
            {udhaar > 0 && (
              <div
                className="bg-amber-500 transition-all duration-500"
                style={{ width: `${Math.max(udhaarPct, 2)}%` }}
              />
            )}
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-between rounded-lg border border-dashed border-border bg-background px-4 py-3 text-xs text-muted-foreground">
            <span>
              No confirmed transactions yet. Confirm an order or load sample
              data to view payment distribution.
            </span>
          </div>
        )}
      </div>

      {/* Bottom 2 Bento Panels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Top Moving SKUs */}
        <div className="card-elevated flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Top-Moving SKUs
            </h2>
            <TrendingUp className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-4 space-y-3.5">
            {insights?.top_moving_skus.length ? (
              insights.top_moving_skus.map((sku, idx) => {
                const pct = Math.max(
                  8,
                  Math.round((sku.revenue / maxSkuRev) * 100)
                );
                return (
                  <div key={`${sku.name}-${idx}`} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate pr-3 font-medium text-foreground">
                        {sku.name}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-foreground">
                        ₹{sku.revenue.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-16 text-right text-xs tabular-nums text-muted-foreground">
                        {sku.qty_sold} sold
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-background px-4 py-7 text-center">
                <Package className="h-6 w-6 text-muted-foreground" />
                <p className="mt-2 text-sm font-medium text-foreground">
                  No sales data yet
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Capture your first order to track best-selling items.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("new-order")}
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Capture Order
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Low Stock Watchlist */}
        <div className="card-elevated flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Low-Stock Watchlist
            </h2>
            <Package className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-4 divide-y divide-border">
            {insights?.low_stock_items.length ? (
              insights.low_stock_items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate("inventory")}
                  className="flex w-full items-center justify-between py-2.5 text-left text-sm transition-colors hover:bg-muted/40"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-medium text-foreground">
                      {item.canonical_name}
                    </p>
                    <p className="text-xs text-muted-foreground">{item.sku}</p>
                  </div>
                  <span className="inline-flex shrink-0 items-center rounded-md bg-amber-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-amber-800">
                    {item.stock_qty} {item.unit} left
                  </span>
                </button>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-background px-4 py-7 text-center">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                <p className="mt-2 text-sm font-medium text-foreground">
                  Inventory looks healthy
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  No items are below their low-stock threshold.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("inventory")}
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
                >
                  View Inventory
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

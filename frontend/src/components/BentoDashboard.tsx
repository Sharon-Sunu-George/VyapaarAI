"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Brain,
  Database,
  IndianRupee,
  Package,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";
import type { DashboardInsights, WorkspaceTab } from "@/types/vyapaar";

interface BentoDashboardProps {
  refreshKey: number;
  onNavigate: (tab: WorkspaceTab) => void;
  onToast: (msg: string) => void;
}

export function BentoDashboard({
  refreshKey,
  onNavigate,
  onToast,
}: BentoDashboardProps) {
  const [data, setData] = useState<DashboardInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await api.getDashboardInsights();
      setData(res);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Failed to load dashboard."
      );
    } finally {
      setLoading(false);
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-32 animate-pulse rounded-xl border border-border bg-card p-5"
          />
        ))}
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card p-5 sm:col-span-2" />
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card p-5 sm:col-span-2" />
      </div>
    );
  }

  const insights = data;

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Bazaar Ledger Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Live store sales, credit, stock alerts, and Merchant Memory accuracy.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            <Database className="h-4 w-4 text-primary" />
            {seeding ? "Seeding..." : "Load Sample Kirana Data"}
          </button>
          <button
            type="button"
            onClick={load}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Top 4 Bento KPI Tiles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <span>Today&apos;s Revenue</span>
            <IndianRupee className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
            ₹{(insights?.today_revenue ?? 0).toLocaleString("en-IN")}
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs tabular-nums text-muted-foreground">
            <span>Cash ₹{insights?.payment_split.cash ?? 0}</span>
            <span>·</span>
            <span>UPI ₹{insights?.payment_split.upi ?? 0}</span>
            <span>·</span>
            <span className="text-warning">
              Udhaar ₹{insights?.payment_split.udhaar ?? 0}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("khata")}
          className="rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/40"
        >
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <span>Total Udhaar</span>
            <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
            ₹{(insights?.total_udhaar_outstanding ?? 0).toLocaleString("en-IN")}
          </div>
          <div className="mt-3 text-xs text-muted-foreground">
            Outstanding Khata credit
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventory")}
          className="rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/40"
        >
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <span>Low Stock Alerts</span>
            <AlertTriangle
              className={`h-4 w-4 ${
                (insights?.low_stock_count ?? 0) > 0
                  ? "text-warning"
                  : "text-muted-foreground"
              }`}
            />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
            {insights?.low_stock_count ?? 0}
          </div>
          <div className="mt-3 text-xs text-muted-foreground">
            SKUs at or below threshold
          </div>
        </button>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <span>AI Auto-Match</span>
            <Brain className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
            {insights?.auto_match_rate ?? 100}%
          </div>
          <div className="mt-3 text-xs tabular-nums text-muted-foreground">
            {insights?.total_aliases_count ?? 0} learned merchant aliases
          </div>
        </div>
      </div>

      {/* Bottom 2 Bento Panels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Top Moving SKUs */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Top-Moving SKUs
            </h2>
            <Sparkles className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-4 divide-y divide-border">
            {insights?.top_moving_skus.length ? (
              insights.top_moving_skus.map((sku, idx) => (
                <div
                  key={`${sku.name}-${idx}`}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-medium text-foreground">
                      {sku.name}
                    </p>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {sku.qty_sold} units sold
                    </p>
                  </div>
                  <div className="shrink-0 font-semibold tabular-nums text-foreground">
                    ₹{sku.revenue.toLocaleString("en-IN")}
                  </div>
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No confirmed sales yet. Create a new order to see top SKUs.
              </p>
            )}
          </div>
        </div>

        {/* Low Stock Watchlist */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Low-Stock Watchlist
            </h2>
            <Package className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-4 divide-y divide-border">
            {insights?.low_stock_items.length ? (
              insights.low_stock_items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-medium text-foreground">
                      {item.canonical_name}
                    </p>
                    <p className="text-xs text-muted-foreground">{item.sku}</p>
                  </div>
                  <span className="inline-flex shrink-0 items-center rounded-md bg-amber-50 px-2 py-1 text-xs font-medium tabular-nums text-amber-800">
                    {item.stock_qty} {item.unit} left
                  </span>
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                All inventory items are well stocked.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

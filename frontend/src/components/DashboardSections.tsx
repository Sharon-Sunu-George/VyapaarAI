"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Receipt,
  Search,
  Sparkles,
} from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useOrderHistory } from "@/hooks/useOrderHistory";

interface SectionProps {
  refreshKey: number;
}

type LedgerFilter = "all" | "pending" | "paid" | "image";

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function KpiBentoStrip({
  refreshKey,
  onNavigate,
}: SectionProps & { onNavigate?: (tab: "ledger" | "memory") => void }) {
  const dashboard = useDashboardData(refreshKey);
  const insights = dashboard.insights;

  const paidCount = insights
    ? Math.max(0, insights.total_orders - insights.pending_payments)
    : 0;
  const pendingCount = insights?.pending_payments ?? 0;
  const totalCount = insights?.total_orders ?? 0;
  const paidPercent =
    totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;
  const maxProductOrders =
    insights && insights.top_products.length > 0
      ? Math.max(...insights.top_products.map((p) => p.orders), 1)
      : 1;

  return (
    <section aria-labelledby="insights-heading" className="space-y-4">
      <h2 id="insights-heading" className="sr-only">
        Business Insights
      </h2>

      {dashboard.error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{dashboard.error}</span>
        </div>
      )}

      {/* 3 Primary Bento KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Confirmed Orders
            </span>
            <Receipt className="h-4 w-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
            {dashboard.isLoading ? "—" : totalCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Verified &amp; saved to ledger
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate?.("ledger")}
          className={`rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            pendingCount > 0
              ? "border-amber-300 bg-amber-50/70 hover:bg-amber-50"
              : "border-border bg-card hover:bg-muted/50"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pending Udhaar
            </span>
            <Clock
              className={`h-4 w-4 ${
                pendingCount > 0 ? "text-warning" : "text-muted-foreground"
              }`}
              aria-hidden="true"
            />
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
              pendingCount > 0 ? "text-warning" : "text-foreground"
            }`}
          >
            {dashboard.isLoading ? "—" : pendingCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {pendingCount > 0
              ? "Tap to review credit orders"
              : "All orders settled"}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.("memory")}
          className="rounded-xl border border-border bg-card p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Learned Aliases
            </span>
            <Sparkles className="h-4 w-4 text-memory" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
            {dashboard.isLoading
              ? "—"
              : (insights?.learned_aliases_count ?? 0)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Shop-specific product nicknames
          </p>
        </button>
      </div>

      {/* Top Products & Paid vs Udhaar Split */}
      {insights && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-xl border border-border bg-card p-4 lg:col-span-7">
            <h3 className="font-heading text-sm font-semibold text-foreground">
              Top Products by Orders
            </h3>
            {insights.top_products.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                No confirmed product data yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {insights.top_products.map((product) => {
                  const widthPct = Math.max(
                    8,
                    Math.round((product.orders / maxProductOrders) * 100),
                  );
                  return (
                    <li key={product.product} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">
                          {product.product}
                        </span>
                        <span className="font-mono tabular-nums text-muted-foreground">
                          {product.orders}{" "}
                          {product.orders === 1 ? "order" : "orders"}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-4 lg:col-span-5 flex flex-col justify-between">
            <div>
              <h3 className="font-heading text-sm font-semibold text-foreground">
                Payment Settlement Split
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Ratio of settled orders vs. pending credit
              </p>
            </div>

            <div className="my-4 space-y-2">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-warning-bg">
                <div
                  className="h-full bg-success transition-all"
                  style={{ width: `${paidPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="inline-flex items-center gap-1.5 text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Paid: <span className="font-mono tabular-nums">{paidCount}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-warning">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Udhaar:{" "}
                  <span className="font-mono tabular-nums">{pendingCount}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export function OrderLedgerSection({ refreshKey }: SectionProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<LedgerFilter>("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const history = useOrderHistory(search, refreshKey);

  const filteredOrders = useMemo(() => {
    if (!history.orders) return [];
    return history.orders.filter((order) => {
      if (filter === "pending") return order.payment_status === "pending";
      if (filter === "paid") return order.payment_status === "paid";
      if (filter === "image") return order.source_type === "image";
      return true;
    });
  }, [history.orders, filter]);

  return (
    <section aria-labelledby="history-heading" className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4 md:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="history-heading"
              className="font-heading text-lg font-semibold text-foreground"
            >
              Order Ledger
            </h2>
            <p className="text-sm text-muted-foreground">
              Search verified orders, filter udhaar balances, and inspect raw
              inputs.
            </p>
          </div>
        </div>

        {/* Search & Filter Chips */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <label htmlFor="order-search" className="sr-only">
              Search orders
            </label>
            <input
              id="order-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search customer or raw order text…"
              className="min-h-[44px] w-full rounded-lg border border-border bg-background pl-9 pr-3 text-[16px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </div>

          <div
            role="group"
            aria-label="Filter orders"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                { id: "all", label: "All" },
                { id: "pending", label: "Pending Udhaar" },
                { id: "paid", label: "Paid" },
                { id: "image", label: "Photo Bills" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`min-h-[40px] rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  filter === chip.id
                    ? "border-primary bg-primary text-white"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {history.error && (
          <p role="alert" className="text-sm text-destructive">
            {history.error}
          </p>
        )}

        {history.isLoading && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Loading order ledger…
          </p>
        )}

        {!history.isLoading && filteredOrders.length === 0 && (
          <div className="rounded-lg border border-dashed border-border bg-background p-8 text-center">
            <p className="text-sm font-medium text-foreground">
              No orders match your current filter.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {search || filter !== "all"
                ? "Try clearing your search or switching back to All."
                : "Capture and confirm your first order to see it here."}
            </p>
          </div>
        )}

        {/* Order Cards */}
        <ul className="space-y-3">
          {filteredOrders.map((order) => {
            const isExpanded = expandedId === order.id;
            const isPending = order.payment_status === "pending";
            return (
              <li
                key={order.id}
                className="rounded-xl border border-border bg-background transition-colors"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setExpandedId(isExpanded ? null : order.id)
                  }
                  className="flex min-h-[56px] w-full flex-wrap items-center justify-between gap-3 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
                >
                  <div className="flex items-center gap-3">
                    <span className="rounded-md bg-muted px-2 py-1 font-mono text-xs font-semibold tabular-nums text-foreground">
                      #{order.id}
                    </span>
                    <div>
                      <p className="font-heading text-sm font-semibold text-foreground">
                        {order.customer_name}
                      </p>
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {order.source_type === "image" ? (
                          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <FileText
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                        <span>{formatRelativeTime(order.created_at)}</span>
                        <span>•</span>
                        <span className="font-mono tabular-nums">
                          {order.items.length}{" "}
                          {order.items.length === 1 ? "item" : "items"}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        isPending
                          ? "bg-warning-bg text-warning"
                          : "bg-success-bg text-success"
                      }`}
                    >
                      {isPending ? (
                        <Clock className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      )}
                      {isPending ? "Udhaar" : "Paid"}
                    </span>
                    {isExpanded ? (
                      <ChevronUp
                        className="h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                    ) : (
                      <ChevronDown
                        className="h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-border bg-card p-4 space-y-3 rounded-b-xl">
                    <ul className="divide-y divide-border text-sm">
                      {order.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between py-2"
                        >
                          <div>
                            <p className="font-medium text-foreground">
                              {item.product_name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Raw: &ldquo;{item.raw_term}&rdquo;
                            </p>
                          </div>
                          <span className="font-mono text-sm tabular-nums text-foreground">
                            {item.quantity ?? "—"}
                            {item.unit ? ` ${item.unit}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {order.notes && (
                      <p className="text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          Notes:
                        </span>{" "}
                        {order.notes}
                      </p>
                    )}

                    <details className="rounded-lg border border-border bg-muted/60 p-2.5 text-xs">
                      <summary className="cursor-pointer font-medium text-muted-foreground">
                        View original raw input
                      </summary>
                      <pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-foreground">
                        {order.raw_input}
                      </pre>
                    </details>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function MerchantMemorySection({ refreshKey }: SectionProps) {
  const [aliasSearch, setAliasSearch] = useState("");
  const dashboard = useDashboardData(refreshKey);

  const filteredAliases = useMemo(() => {
    if (!dashboard.aliases) return [];
    const q = aliasSearch.trim().toLowerCase();
    if (!q) return dashboard.aliases;
    return dashboard.aliases.filter(
      (a) =>
        a.alias_term.toLowerCase().includes(q) ||
        a.canonical_name.toLowerCase().includes(q),
    );
  }, [dashboard.aliases, aliasSearch]);

  return (
    <section aria-labelledby="aliases-heading" className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4 md:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="aliases-heading"
              className="font-heading text-lg font-semibold text-foreground"
            >
              Merchant Memory
            </h2>
            <p className="text-sm text-muted-foreground">
              Shop-specific product aliases learned automatically from your
              review corrections.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <label htmlFor="alias-search" className="sr-only">
              Search aliases
            </label>
            <input
              id="alias-search"
              type="search"
              value={aliasSearch}
              onChange={(event) => setAliasSearch(event.target.value)}
              placeholder="Filter aliases…"
              className="min-h-[44px] w-full rounded-lg border border-border bg-background pl-9 pr-3 text-[16px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </div>
        </div>

        {dashboard.error && (
          <p role="alert" className="text-sm text-destructive">
            {dashboard.error}
          </p>
        )}

        {!dashboard.isLoading && filteredAliases.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-background p-8 text-center">
            <BookOpen
              className="mx-auto mb-2 h-6 w-6 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-foreground">
              No learned aliases yet.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              When you edit an extracted product name during review, VyapaarAI
              remembers it here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-muted text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Informal Shop Term
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Canonical Product
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Uses
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Updated
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredAliases.map((alias) => (
                  <tr key={alias.id} className="bg-card">
                    <td className="px-4 py-3 font-medium text-foreground">
                      &ldquo;{alias.alias_term}&rdquo;
                    </td>
                    <td className="px-4 py-3 text-memory font-medium">
                      → {alias.canonical_name}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground">
                      {alias.usage_count}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                      {formatRelativeTime(alias.updated_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

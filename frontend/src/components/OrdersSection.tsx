"use client";

import { Fragment, useMemo, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  PlusCircle,
  RotateCw,
  Search,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { useOrderHistory } from "@/hooks/useOrderHistory";
import { cn, formatDate, formatQuantity } from "@/lib/format";
import type {
  LedgerFilter,
  OrderResponse,
  PaymentStatus,
  WorkspaceTab,
} from "@/types/vyapaar";

interface OrdersSectionProps {
  refreshKey: number;
  filter: LedgerFilter;
  onFilterChange: (filter: LedgerFilter) => void;
  onNavigate: (tab: WorkspaceTab, filter?: LedgerFilter) => void;
}

const FILTERS: { id: LedgerFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "Udhaar" },
  { id: "paid", label: "Paid" },
];

export function OrdersSection({
  refreshKey,
  filter,
  onFilterChange,
  onNavigate,
}: OrdersSectionProps) {
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const history = useOrderHistory(search, refreshKey);

  const counts = useMemo(() => {
    const orders = history.orders ?? [];
    return {
      all: orders.length,
      pending: orders.filter((order) => order.payment_status === "pending")
        .length,
      paid: orders.filter((order) => order.payment_status === "paid").length,
    };
  }, [history.orders]);

  const filteredOrders = useMemo(() => {
    const orders = history.orders ?? [];
    if (filter === "pending") {
      return orders.filter((order) => order.payment_status === "pending");
    }
    if (filter === "paid") {
      return orders.filter((order) => order.payment_status === "paid");
    }
    return orders;
  }, [history.orders, filter]);

  const isFiltering = search.trim() !== "" || filter !== "all";
  const showCounts = !history.isLoading && history.orders !== null;

  function toggleExpanded(id: number) {
    setExpandedId((current) => (current === id ? null : id));
  }

  function clearFilters() {
    setSearch("");
    onFilterChange("all");
  }

  return (
    <section aria-labelledby="orders-title" className="space-y-5">
      <PageHeader
        id="orders-title"
        title="Orders"
        description="View saved orders and track customer payments."
      />

      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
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
              placeholder="Search customer or order…"
              className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-12 text-[16px] text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div
            role="group"
            aria-label="Filter orders"
            className="inline-flex w-full rounded-lg border border-border bg-card p-0.5 sm:w-auto"
          >
            {FILTERS.map((chip) => {
              const isActive = filter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onFilterChange(chip.id)}
                  className={cn(
                    "inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex-none",
                    isActive
                      ? "bg-primary text-white"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {chip.label}
                  {showCounts ? (
                    <span
                      className={cn(
                        "text-[11px] tabular-nums",
                        isActive ? "text-white/75" : "text-muted-foreground",
                      )}
                    >
                      {counts[chip.id]}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {history.error ? (
            <ErrorState message={history.error} onRetry={history.retry} />
          ) : history.isLoading ? (
            <LoadingRows />
          ) : filteredOrders.length === 0 ? (
            <EmptyState
              isFiltering={isFiltering}
              onClear={clearFilters}
              onCapture={() => onNavigate("new-order")}
            />
          ) : (
            <>
              <table className="hidden w-full table-fixed border-collapse text-left text-sm lg:table">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th scope="col" className="w-20 px-4 py-2.5">
                      Order
                    </th>
                    <th scope="col" className="w-[20%] px-3 py-2.5">
                      Customer
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Items
                    </th>
                    <th scope="col" className="w-28 px-3 py-2.5">
                      Date
                    </th>
                    <th scope="col" className="w-28 px-3 py-2.5">
                      Payment
                    </th>
                    <th scope="col" className="w-12 px-2 py-2.5">
                      <span className="sr-only">Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order) => {
                    const isExpanded = expandedId === order.id;
                    return (
                      <Fragment key={order.id}>
                        <tr
                          key={order.id}
                          onClick={() => toggleExpanded(order.id)}
                          className="cursor-pointer border-b border-border transition-colors hover:bg-muted/40"
                        >
                          <td className="px-4 py-3 text-xs font-semibold tabular-nums text-muted-foreground">
                            #{order.id}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-medium text-foreground">
                                {order.customer_name}
                              </span>
                              {order.source_type === "image" ? (
                                <Camera
                                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                                  aria-label="From a bill photo"
                                />
                              ) : (
                                <FileText
                                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                                  aria-label="From WhatsApp text"
                                />
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-muted-foreground">
                            <span className="line-clamp-1">
                              {order.items
                                .slice(0, 2)
                                .map((item) => item.product_name)
                                .join(", ")}
                              {order.items.length > 2
                                ? ` +${order.items.length - 2} more`
                                : ""}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-muted-foreground">
                            {formatDate(order.created_at)}
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge status={order.payment_status} />
                          </td>
                          <td className="px-2 py-3 text-right">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                toggleExpanded(order.id);
                              }}
                              aria-expanded={isExpanded}
                              aria-controls={`order-details-${order.id}`}
                              aria-label={`${
                                isExpanded ? "Hide" : "Show"
                              } details for order ${order.id}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              <ChevronDown
                                className={cn(
                                  "h-4 w-4 transition-transform",
                                  isExpanded && "rotate-180",
                                )}
                                aria-hidden="true"
                              />
                            </button>
                          </td>
                        </tr>
                        {isExpanded ? (
                          <tr
                            id={`order-details-${order.id}`}
                            className="border-b border-border bg-muted/25 last:border-b-0"
                          >
                            <td colSpan={6} className="px-5">
                              <OrderDetails order={order} />
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>

              <ul className="divide-y divide-border lg:hidden">
                {filteredOrders.map((order) => {
                  const isExpanded = expandedId === order.id;
                  return (
                    <li key={order.id}>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={`order-details-mobile-${order.id}`}
                        onClick={() => toggleExpanded(order.id)}
                        className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                      >
                        <div className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-foreground">
                            {order.customer_name}
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              {order.source_type === "image" ? (
                                <Camera
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              ) : (
                                <FileText
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="tabular-nums">#{order.id}</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDate(order.created_at)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {order.items.length}{" "}
                              {order.items.length === 1 ? "item" : "items"}
                            </span>
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <StatusBadge status={order.payment_status} />
                          <ChevronDown
                            className={cn(
                              "h-4 w-4 text-muted-foreground transition-transform",
                              isExpanded && "rotate-180",
                            )}
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                      {isExpanded ? (
                        <div
                          id={`order-details-mobile-${order.id}`}
                          className="border-t border-border bg-muted/20 px-4"
                        >
                          <OrderDetails order={order} />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function StatusBadge({ status }: { status: PaymentStatus }) {
  const isPending = status === "pending";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold",
        isPending
          ? "bg-warning-bg text-warning"
          : "bg-success-bg text-success",
      )}
    >
      {isPending ? (
        <Clock className="h-3 w-3" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
      )}
      {isPending ? "Udhaar" : "Paid"}
    </span>
  );
}

function OrderDetails({ order }: { order: OrderResponse }) {
  return (
    <div className="grid gap-5 py-4 lg:grid-cols-2">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Items ({order.items.length})
        </p>
        <ul className="mt-2 divide-y divide-border">
          {order.items.map((item) => (
            <li
              key={item.id}
              className="flex items-start justify-between gap-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium text-foreground">
                  {item.product_name}
                </p>
                {item.raw_term && item.raw_term !== item.product_name ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Written as “{item.raw_term}”
                  </p>
                ) : null}
              </div>
              <span className="shrink-0 tabular-nums text-foreground">
                {formatQuantity(item.quantity, item.unit)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-3">
        {order.notes ? (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Notes
            </p>
            <p className="mt-1 text-sm leading-relaxed text-foreground">
              {order.notes}
            </p>
          </div>
        ) : null}
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {order.source_type === "image"
              ? "Text read from bill"
              : "Original message"}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
            {order.raw_input}
          </p>
        </div>
      </div>
    </div>
  );
}

function LoadingRows() {
  return (
    <div role="status" aria-label="Loading orders">
      <div aria-hidden="true" className="divide-y divide-border">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="h-16 animate-pulse bg-muted/40" />
        ))}
      </div>
    </div>
  );
}

function EmptyState({
  isFiltering,
  onClear,
  onCapture,
}: {
  isFiltering: boolean;
  onClear: () => void;
  onCapture: () => void;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-sm font-semibold text-foreground">
        {isFiltering ? "No matching orders" : "No orders yet"}
      </p>
      <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {isFiltering
          ? "Try a different search or switch the filter back to All."
          : "Your confirmed orders will appear here."}
      </p>
      <button
        type="button"
        onClick={isFiltering ? onClear : onCapture}
        className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {isFiltering ? (
          <X className="h-4 w-4" aria-hidden="true" />
        ) : (
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
        )}
        {isFiltering ? "Clear filters" : "Capture an order"}
      </button>
    </div>
  );
}

function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="px-6 py-12 text-center">
      <AlertCircle
        className="mx-auto h-5 w-5 text-warning"
        aria-hidden="true"
      />
      <p className="mt-2 text-sm font-semibold text-foreground">
        Couldn’t load your orders
      </p>
      <p
        className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground"
        title={message}
      >
        Check the shop database connection, then try again.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <RotateCw className="h-4 w-4" aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}

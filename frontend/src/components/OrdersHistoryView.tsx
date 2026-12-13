"use client";

import { useEffect, useState } from "react";
import { ClipboardList, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import type { Order } from "@/types/vyapaar";

interface OrdersHistoryViewProps {
  refreshKey: number;
  onToast: (msg: string) => void;
}

export function OrdersHistoryView({
  refreshKey,
  onToast,
}: OrdersHistoryViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<"all" | "confirmed" | "pending_review">(
    "all"
  );
  const [loading, setLoading] = useState(true);

  async function load(statusFilter = filter) {
    setLoading(true);
    try {
      const data = await api.listOrders(statusFilter);
      setOrders(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey, filter]);

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Order History
          </h1>
          <p className="text-sm text-muted-foreground">
            All confirmed and pending-review kirana orders.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border bg-card p-0.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "confirmed", label: "Confirmed" },
                { id: "pending_review", label: "Pending" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                  filter === tab.id
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => load(filter)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl border border-border bg-card"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium text-foreground">
            No orders found
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Capture a new order or load sample data from the Overview tab.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <div
              key={order.id}
              className="rounded-xl border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {order.order_number}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                      order.status === "confirmed"
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {order.status === "confirmed" ? "Confirmed" : "Pending"}
                  </span>
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium uppercase text-muted-foreground">
                    {order.payment_mode}
                  </span>
                </div>
                <div className="text-base font-semibold tabular-nums text-foreground">
                  ₹{order.total_amount.toLocaleString("en-IN")}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  Customer: {order.customer_name || "Walk-in Customer"}
                </span>
                <span>
                  {new Date(order.created_at).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {order.items.map((it) => (
                  <span
                    key={it.id}
                    className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
                  >
                    {it.quantity} {it.unit} {it.matched_name} ·{" "}
                    <span className="tabular-nums font-medium">
                      ₹{it.line_total}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

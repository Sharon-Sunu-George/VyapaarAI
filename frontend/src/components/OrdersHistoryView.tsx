"use client";

import { useEffect, useState } from "react";
import {
  ClipboardList,
  MessageCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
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
  const [search, setSearch] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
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

  const filteredOrders = orders.filter((o) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      o.order_number.toLowerCase().includes(q) ||
      (o.customer_name || "walk-in customer").toLowerCase().includes(q) ||
      o.items.some((it) => it.matched_name.toLowerCase().includes(q))
    );
  });

  function shareOnWhatsApp(order: Order) {
    const lines = order.items
      .map(
        (it) =>
          `• ${it.quantity} ${it.unit} ${it.matched_name} — ₹${it.line_total}`
      )
      .join("\n");
    const msg = `*VyapaarAI Bill (${order.order_number})*\nCustomer: ${
      order.customer_name || "Walk-in"
    }\n\n${lines}\n\n*Total: ₹${order.total_amount}* (${order.payment_mode.toUpperCase()})`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Order History
          </h1>
          <p className="text-sm text-muted-foreground">
            Click any order to inspect the original input and digital bill.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order, customer, item..."
              className="h-9 w-56 rounded-lg border border-border bg-card pl-9 pr-3 text-sm text-foreground focus:border-primary focus:outline-none"
            />
          </div>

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
            title="Refresh orders"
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
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium text-foreground">
            No matching orders found
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Try clearing your search or capture a new order.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => (
            <div
              key={order.id}
              onClick={() => setSelectedOrder(order)}
              className="card-elevated card-elevated-interactive cursor-pointer rounded-xl border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {order.order_number}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      order.status === "confirmed"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {order.status === "confirmed" ? "Confirmed" : "Pending"}
                  </span>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium uppercase text-muted-foreground">
                    {order.payment_mode}
                  </span>
                </div>
                <div className="text-base font-bold tabular-nums text-foreground">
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
                    <span className="font-medium tabular-nums">
                      ₹{it.line_total}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Slide-over Bill Drawer */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col border-l border-border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <h2 className="font-mono text-sm font-bold text-foreground">
                  {selectedOrder.order_number}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {selectedOrder.customer_name || "Walk-in Customer"} ·{" "}
                  {selectedOrder.payment_mode.toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-4 overflow-y-auto">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Original Input
                </h3>
                <div className="mt-1.5 whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs text-foreground">
                  {selectedOrder.raw_input_ref || "Manual entry"}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Digital Bill
                </h3>
                <div className="mt-2 divide-y divide-border rounded-lg border border-border">
                  {selectedOrder.items.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between px-3 py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-medium text-foreground">
                          {it.matched_name}
                        </p>
                        <p className="text-xs tabular-nums text-muted-foreground">
                          {it.quantity} {it.unit} × ₹{it.unit_price}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums text-foreground">
                        ₹{it.line_total.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-border pt-4">
              <div className="flex items-center justify-between text-base font-bold">
                <span>Total</span>
                <span className="tabular-nums">
                  ₹{selectedOrder.total_amount.toLocaleString("en-IN")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => shareOnWhatsApp(selectedOrder)}
                className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white hover:bg-primary-hover"
              >
                <MessageCircle className="h-4 w-4" />
                Share on WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

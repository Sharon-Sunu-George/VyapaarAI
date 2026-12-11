"use client";

import { useState } from "react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useOrderHistory } from "@/hooks/useOrderHistory";

interface DashboardSectionsProps {
  refreshKey: number;
}

export function DashboardSections({ refreshKey }: DashboardSectionsProps) {
  const [search, setSearch] = useState("");
  const dashboard = useDashboardData(refreshKey);
  const history = useOrderHistory(search, refreshKey);

  return (
    <>
      <section aria-labelledby="insights-heading">
        <h2 id="insights-heading">Insights</h2>
        {dashboard.error && <p role="alert">{dashboard.error}</p>}
        {dashboard.isLoading && <p>Loading insights…</p>}
        {dashboard.insights && (
          <dl>
            <dt>Total orders</dt>
            <dd>{dashboard.insights.total_orders}</dd>
            <dt>Pending payments</dt>
            <dd>{dashboard.insights.pending_payments}</dd>
            <dt>Learned aliases</dt>
            <dd>{dashboard.insights.learned_aliases_count}</dd>
          </dl>
        )}
        {dashboard.insights && (
          <>
            <h3>Top products</h3>
            <ul>
              {dashboard.insights.top_products.map((product) => (
                <li key={`${product.product_name}-${product.unit ?? ""}`}>
                  {product.product_name}: {product.quantity}
                  {product.unit ? ` ${product.unit}` : ""}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="history-heading">
        <h2 id="history-heading">Order history</h2>
        <label htmlFor="order-search">Search orders</label>
        <input
          id="order-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {history.error && <p role="alert">{history.error}</p>}
        {history.isLoading && <p>Loading orders…</p>}
        {history.orders && history.orders.length === 0 && (
          <p>No orders found.</p>
        )}
        {history.orders && history.orders.length > 0 && (
          <ul>
            {history.orders.map((order) => (
              <li key={order.id}>
                <details>
                  <summary>
                    Order {order.id} — {order.customer_name} —{" "}
                    {order.payment_status} — {order.created_at}
                  </summary>
                  <p>
                    {order.item_count} items; total {order.total_amount}
                  </p>
                  <ul>
                    {order.items.map((item) => (
                      <li key={item.id}>
                        {item.item_name}: {item.quantity ?? "—"}
                        {item.unit ? ` ${item.unit}` : ""}
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="aliases-heading">
        <h2 id="aliases-heading">Learned aliases</h2>
        {dashboard.aliases && dashboard.aliases.length === 0 && (
          <p>No learned aliases.</p>
        )}
        {dashboard.aliases && dashboard.aliases.length > 0 && (
          <ul>
            {dashboard.aliases.map((alias) => (
              <li key={alias.id}>
                {alias.alias_term} → {alias.canonical_name} (
                {alias.usage_count})
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

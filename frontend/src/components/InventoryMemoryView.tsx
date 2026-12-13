"use client";

import { useEffect, useState } from "react";
import { Brain, Package, Search, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { InventoryItem, MerchantAlias } from "@/types/vyapaar";

interface InventoryMemoryViewProps {
  refreshKey: number;
  onToast: (msg: string) => void;
}

export function InventoryMemoryView({
  refreshKey,
  onToast,
}: InventoryMemoryViewProps) {
  const [subTab, setSubTab] = useState<"inventory" | "aliases">("inventory");
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [aliases, setAliases] = useState<MerchantAlias[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [inv, al] = await Promise.all([
        api.listInventory(search || undefined),
        api.listAliases(),
      ]);
      setItems(inv);
      setAliases(al);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load inventory.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey, search]);

  async function handleQuickUpdate(
    id: number,
    patch: { stock_qty?: number; unit_price?: number }
  ) {
    try {
      const updated = await api.updateInventoryItem(id, patch);
      setItems((prev) => prev.map((it) => (it.id === id ? updated : it)));
      onToast("Inventory updated.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Update failed.");
    }
  }

  async function handleDeleteAlias(id: number) {
    try {
      await api.deleteAlias(id);
      setAliases((prev) => prev.filter((a) => a.id !== id));
      onToast("Alias removed from Merchant Memory.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to delete alias.");
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Inventory &amp; Merchant Memory
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage store SKUs, stock levels, and learned Hinglish aliases.
          </p>
        </div>

        <div className="flex rounded-lg border border-border bg-card p-0.5">
          <button
            type="button"
            onClick={() => setSubTab("inventory")}
            className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium ${
              subTab === "inventory"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            Inventory ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("aliases")}
            className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium ${
              subTab === "aliases"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            Learned Aliases ({aliases.length})
          </button>
        </div>
      </div>

      {subTab === "inventory" ? (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, name, or category..."
              className="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm text-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price (₹)</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-muted-foreground">
                      Loading inventory...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-muted-foreground">
                      No inventory items found.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {item.canonical_name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.sku} · {item.unit}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {item.category}
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          defaultValue={item.unit_price}
                          onBlur={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!Number.isNaN(val) && val !== item.unit_price) {
                              handleQuickUpdate(item.id, { unit_price: val });
                            }
                          }}
                          className="h-8 w-20 rounded-md border border-border bg-background px-2 text-sm tabular-nums focus:border-primary focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          defaultValue={item.stock_qty}
                          onBlur={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!Number.isNaN(val) && val !== item.stock_qty) {
                              handleQuickUpdate(item.id, { stock_qty: val });
                            }
                          }}
                          className="h-8 w-20 rounded-md border border-border bg-background px-2 text-sm tabular-nums focus:border-primary focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-3">
                        {item.is_low_stock ? (
                          <span className="inline-flex rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                            Low Stock
                          </span>
                        ) : (
                          <span className="inline-flex rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                            In Stock
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Raw Alias</th>
                <th className="px-4 py-3">Mapped SKU</th>
                <th className="px-4 py-3">Uses</th>
                <th className="px-4 py-3">Confidence</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {aliases.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-muted-foreground">
                    No learned aliases yet.
                  </td>
                </tr>
              ) : (
                aliases.map((al) => (
                  <tr key={al.id}>
                    <td className="px-4 py-3 font-mono text-xs text-foreground">
                      {al.raw_alias}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {al.canonical_name}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">
                      {al.usage_count}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">
                      {Math.round(al.confidence_score * 100)}%
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteAlias(al.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                        title="Delete alias"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

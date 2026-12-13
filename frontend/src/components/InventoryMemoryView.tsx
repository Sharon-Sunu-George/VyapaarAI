"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Brain,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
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
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSku, setNewSku] = useState({
    sku: "",
    canonical_name: "",
    category: "General",
    unit: "pcs",
    unit_price: "",
    stock_qty: "",
    low_stock_threshold: "5",
  });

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

  async function handleCreateSku(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await api.createInventoryItem({
        sku: newSku.sku.trim(),
        canonical_name: newSku.canonical_name.trim(),
        category: newSku.category.trim() || "General",
        unit: newSku.unit.trim() || "pcs",
        unit_price: parseFloat(newSku.unit_price) || 0,
        stock_qty: parseFloat(newSku.stock_qty) || 0,
        low_stock_threshold: parseFloat(newSku.low_stock_threshold) || 5,
      });
      setItems((prev) => [created, ...prev]);
      setShowAddModal(false);
      setNewSku({
        sku: "",
        canonical_name: "",
        category: "General",
        unit: "pcs",
        unit_price: "",
        stock_qty: "",
        low_stock_threshold: "5",
      });
      onToast(`Added ${created.canonical_name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to add SKU.");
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
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Inventory &amp; Merchant Memory
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage store SKUs, stock levels, and learned Hinglish aliases.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-xl border border-border bg-muted/80 p-1">
            <button
              type="button"
              onClick={() => setSubTab("inventory")}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
                subTab === "inventory"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              Inventory ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("aliases")}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
                subTab === "aliases"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Brain className="h-3.5 w-3.5 text-primary" />
              Learned Aliases ({aliases.length})
            </button>
          </div>

          {subTab === "inventory" && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-primary-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              Add SKU
            </button>
          )}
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
              className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm text-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div className="card-elevated overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price (₹)</th>
                  <th className="px-4 py-3">Stock Level</th>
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
                  items.map((item) => {
                    const maxBar = Math.max(item.low_stock_threshold * 3, 20);
                    const pct = Math.min(
                      100,
                      Math.round((item.stock_qty / maxBar) * 100)
                    );
                    const isOut = item.stock_qty <= 0;
                    return (
                      <tr key={item.id} className="hover:bg-muted/30">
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
                            className="h-8 w-20 rounded-lg border border-border bg-background px-2 text-sm tabular-nums focus:border-primary focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <input
                              type="number"
                              defaultValue={item.stock_qty}
                              onBlur={(e) => {
                                const val = parseFloat(e.target.value);
                                if (!Number.isNaN(val) && val !== item.stock_qty) {
                                  handleQuickUpdate(item.id, { stock_qty: val });
                                }
                              }}
                              className="h-8 w-16 rounded-lg border border-border bg-background px-2 text-sm tabular-nums focus:border-primary focus:outline-none"
                            />
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                              <div
                                className={`h-full rounded-full ${
                                  isOut
                                    ? "bg-red-500"
                                    : item.is_low_stock
                                    ? "bg-amber-500"
                                    : "bg-emerald-500"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {isOut ? (
                            <span className="inline-flex rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
                              Out of Stock
                            </span>
                          ) : item.is_low_stock ? (
                            <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                              Low Stock
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                              Healthy
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {aliases.length === 0 ? (
            <div className="col-span-full rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
              No learned aliases yet. Confirm an order with remapped items to
              train Merchant Memory.
            </div>
          ) : (
            aliases.map((al) => (
              <div
                key={al.id}
                className="card-elevated flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                      &ldquo;{al.raw_alias}&rdquo;
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="truncate text-sm font-semibold text-foreground">
                      {al.canonical_name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                      <Sparkles className="h-3 w-3" />
                      Trained
                    </span>
                    <span className="tabular-nums">Used {al.usage_count}x</span>
                    <span>·</span>
                    <span className="tabular-nums">
                      {Math.round(al.confidence_score * 100)}% confidence
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteAlias(al.id)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                  title="Delete alias"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Add SKU Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleCreateSku}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Add New SKU
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-muted-foreground">
                  Product Name
                </label>
                <input
                  required
                  value={newSku.canonical_name}
                  onChange={(e) =>
                    setNewSku({ ...newSku, canonical_name: e.target.value })
                  }
                  placeholder="e.g. Amul Taaza Milk 500ml"
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  SKU Code
                </label>
                <input
                  required
                  value={newSku.sku}
                  onChange={(e) =>
                    setNewSku({ ...newSku, sku: e.target.value })
                  }
                  placeholder="SKU-MILK-500"
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Unit
                </label>
                <input
                  required
                  value={newSku.unit}
                  onChange={(e) =>
                    setNewSku({ ...newSku, unit: e.target.value })
                  }
                  placeholder="pkt / kg / pcs"
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Price (₹)
                </label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={newSku.unit_price}
                  onChange={(e) =>
                    setNewSku({ ...newSku, unit_price: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Opening Stock
                </label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={newSku.stock_qty}
                  onChange={(e) =>
                    setNewSku({ ...newSku, stock_qty: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="h-10 rounded-xl border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Save SKU
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

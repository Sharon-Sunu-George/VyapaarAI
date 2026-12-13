"use client";

import { useEffect, useState } from "react";
import { Plus, Search, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import type { InventoryItem } from "@/types/vyapaar";

interface InventoryMemoryViewProps {
  refreshKey: number;
  onToast: (msg: string) => void;
}

export function InventoryMemoryView({
  refreshKey,
  onToast,
}: InventoryMemoryViewProps) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSku, setNewSku] = useState({
    sku: "",
    canonical_name: "",
    category: "Groceries & Staples",
    unit: "pcs",
    unit_price: "",
    stock_qty: "",
    low_stock_threshold: "5",
    expiry_date: "",
  });

  async function load() {
    setLoading(true);
    try {
      const inv = await api.listInventory(search || undefined);
      setItems(inv);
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

  async function handleCreateSku(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await api.createInventoryItem({
        sku: newSku.sku.trim(),
        canonical_name: newSku.canonical_name.trim(),
        category: newSku.category || "Groceries & Staples",
        unit: newSku.unit || "pcs",
        unit_price: parseFloat(newSku.unit_price) || 0,
        stock_qty: parseFloat(newSku.stock_qty) || 0,
        low_stock_threshold: parseFloat(newSku.low_stock_threshold) || 5,
      });
      const createdWithExpiry: InventoryItem = {
        ...created,
        expiry_date: newSku.expiry_date || undefined,
      };
      setItems((prev) => [createdWithExpiry, ...prev]);
      setShowAddModal(false);
      setNewSku({
        sku: "",
        canonical_name: "",
        category: "Groceries & Staples",
        unit: "pcs",
        unit_price: "",
        stock_qty: "",
        low_stock_threshold: "5",
        expiry_date: "",
      });
      onToast(`Added ${created.canonical_name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to add SKU.");
    }
  }

  async function handleLoadStarterSkus() {
    const starters = [
      {
        sku: "SKU-CHINI-1K",
        canonical_name: "Uttam Sugar (Chini) 1kg",
        category: "Groceries & Staples",
        unit: "kg",
        unit_price: 48,
        stock_qty: 40,
        low_stock_threshold: 10,
      },
      {
        sku: "SKU-ATTA-5K",
        canonical_name: "Aashirvaad Chakki Atta 5kg",
        category: "Groceries & Staples",
        unit: "pkt",
        unit_price: 245,
        stock_qty: 18,
        low_stock_threshold: 5,
      },
      {
        sku: "SKU-MAGGI-70G",
        canonical_name: "Maggi Masala Noodles 70g",
        category: "Snacks & Beverages",
        unit: "pkt",
        unit_price: 14,
        stock_qty: 60,
        low_stock_threshold: 12,
      },
      {
        sku: "SKU-BUTTER-100G",
        canonical_name: "Amul Butter 100g",
        category: "Dairy & Bakery",
        unit: "pkt",
        unit_price: 58,
        stock_qty: 15,
        low_stock_threshold: 5,
      },
    ];
    for (const s of starters) {
      await api.createInventoryItem(s);
    }
    await load();
    onToast("Loaded starter Kirana SKUs.");
  }

  function handleDeleteItem(id: number) {
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    try {
      window.localStorage.setItem("vyapaar_inventory", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    onToast("SKU removed from inventory.");
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Inventory ({items.length})
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage store SKUs, stock levels, and product expiry health.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary-hover"
        >
          <Plus className="h-3.5 w-3.5" />
          Add SKU
        </button>
      </div>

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
        <table className="w-full min-w-[740px] text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Price (₹)</th>
              <th className="px-4 py-3">Stock Level</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-muted-foreground">
                  Loading inventory...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">
                  <p>No inventory items found.</p>
                  <button
                    type="button"
                    onClick={handleLoadStarterSkus}
                    className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    Load Starter Kirana SKUs
                  </button>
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
                let expiryState: "expired" | "near" | "fresh" = "fresh";
                if (item.expiry_date) {
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  const exp = new Date(item.expiry_date);
                  const diffDays = Math.ceil(
                    (exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
                  );
                  if (diffDays < 0) expiryState = "expired";
                  else if (diffDays <= 7) expiryState = "near";
                }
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
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {item.category}
                    </td>
                    <td className="px-4 py-3 font-medium tabular-nums text-foreground">
                      ₹{item.unit_price.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="w-10 text-xs font-medium tabular-nums text-foreground">
                          {item.stock_qty}
                        </span>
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
                    <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">
                      {item.expiry_date || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {expiryState === "expired" ? (
                        <span className="inline-flex rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
                          Expired / Bad
                        </span>
                      ) : expiryState === "near" ? (
                        <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          Near Expiry / Check
                        </span>
                      ) : isOut ? (
                        <span className="inline-flex rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
                          Out of Stock
                        </span>
                      ) : item.is_low_stock ? (
                        <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          Low Stock
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                          Fresh / Good
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                        title="Delete SKU"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add New SKU Modal */}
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
                  Category
                </label>
                <select
                  value={newSku.category}
                  onChange={(e) =>
                    setNewSku({ ...newSku, category: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-2.5 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="Groceries & Staples">Groceries &amp; Staples</option>
                  <option value="Dairy & Bakery">Dairy &amp; Bakery</option>
                  <option value="Snacks & Beverages">Snacks &amp; Beverages</option>
                  <option value="Personal Care">Personal Care</option>
                  <option value="Household">Household</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Unit
                </label>
                <select
                  value={newSku.unit}
                  onChange={(e) =>
                    setNewSku({ ...newSku, unit: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-2.5 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="pcs">pcs</option>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="ltr">ltr</option>
                  <option value="ml">ml</option>
                  <option value="pkt">pkt</option>
                  <option value="bori">bori</option>
                  <option value="peti">peti</option>
                </select>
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

              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Expiry Date
                </label>
                <input
                  type="date"
                  value={newSku.expiry_date}
                  onChange={(e) =>
                    setNewSku({ ...newSku, expiry_date: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm focus:border-primary focus:outline-none"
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
                className="h-10 whitespace-nowrap rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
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

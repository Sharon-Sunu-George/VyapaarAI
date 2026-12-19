"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Brain,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PageHeader } from "@/components/PageHeader";
import { api } from "@/lib/api";
import type { InventoryItem, MerchantAlias } from "@/types/vyapaar";

interface InventoryMemoryViewProps {
  refreshKey: number;
  onToast: (msg: string) => void;
  initialSubTab?: "catalog" | "memory";
}

export function InventoryMemoryView({
  refreshKey,
  onToast,
  initialSubTab = "catalog",
}: InventoryMemoryViewProps) {
  const [subTab, setSubTab] = useState<"catalog" | "memory">(initialSubTab);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [aliases, setAliases] = useState<MerchantAlias[]>([]);
  const [search, setSearch] = useState("");
  const [aliasSearch, setAliasSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [aliasesLoading, setAliasesLoading] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: "sku"; id: number; name: string }
    | { type: "alias"; id: number; name: string }
    | null
  >(null);

  const [showAddAliasModal, setShowAddAliasModal] = useState(false);
  const [newAliasRaw, setNewAliasRaw] = useState("");
  const [newAliasSkuId, setNewAliasSkuId] = useState<string>("");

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

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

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

  async function loadAliases() {
    setAliasesLoading(true);
    try {
      const list = await api.listAliases();
      setAliases(list);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Failed to load merchant memory."
      );
    } finally {
      setAliasesLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey, search]);

  useEffect(() => {
    loadAliases();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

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
        expiry_date: newSku.expiry_date || undefined,
      });
      setItems((prev) => [created, ...prev]);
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

  async function handleSaveEditSku(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    try {
      const updated = await api.updateInventoryItem(editingItem.id, {
        canonical_name: editingItem.canonical_name.trim(),
        category: editingItem.category,
        unit: editingItem.unit,
        unit_price: Number(editingItem.unit_price) || 0,
        stock_qty: Number(editingItem.stock_qty) || 0,
        low_stock_threshold: Number(editingItem.low_stock_threshold) || 0,
        expiry_date: editingItem.expiry_date || null,
      });
      setItems((prev) =>
        prev.map((i) => (i.id === updated.id ? updated : i))
      );
      setEditingItem(null);
      onToast(`Updated ${updated.canonical_name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to update SKU.");
    }
  }

  async function handleQuickRestock(item: InventoryItem, delta: number) {
    const nextQty = Math.max(0, Math.round((item.stock_qty + delta) * 100) / 100);
    try {
      const updated = await api.updateInventoryItem(item.id, {
        stock_qty: nextQty,
      });
      setItems((prev) =>
        prev.map((i) => (i.id === updated.id ? updated : i))
      );
      onToast(`${item.canonical_name}: stock ${nextQty} ${item.unit}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to update stock.");
    }
  }

  async function handleCreateAlias(e: React.FormEvent) {
    e.preventDefault();
    const skuId = Number(newAliasSkuId);
    const inv = items.find((i) => i.id === skuId);
    if (!newAliasRaw.trim() || !inv) {
      onToast("Enter a nickname and select a catalog item.");
      return;
    }
    try {
      const created = await api.createAlias({
        raw_alias: newAliasRaw.trim(),
        inventory_item_id: inv.id,
        canonical_name: inv.canonical_name,
      });
      setAliases((prev) => [
        created,
        ...prev.filter((a) => a.id !== created.id),
      ]);
      setShowAddAliasModal(false);
      setNewAliasRaw("");
      setNewAliasSkuId("");
      onToast(`Saved "${created.raw_alias}" → ${inv.canonical_name}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to save nickname.");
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

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.type === "sku") {
        await api.deleteInventoryItem(deleteTarget.id);
        setItems((prev) => prev.filter((i) => i.id !== deleteTarget.id));
        onToast(`Removed ${deleteTarget.name} from inventory.`);
      } else {
        await api.deleteAlias(deleteTarget.id);
        setAliases((prev) => prev.filter((a) => a.id !== deleteTarget.id));
        onToast(`Removed nickname "${deleteTarget.name}".`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to delete.");
    } finally {
      setDeleteTarget(null);
    }
  }

  const filteredAliases = aliases.filter((a) => {
    if (!aliasSearch.trim()) return true;
    const q = aliasSearch.toLowerCase();
    return (
      a.raw_alias.toLowerCase().includes(q) ||
      a.canonical_name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title="Inventory & Merchant Memory"
        description="Manage store SKUs, stock levels, and customer nicknames learned by AI."
        action={
          subTab === "catalog" ? (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary-hover"
            >
              <Plus className="h-4 w-4" />
              Add SKU
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowAddAliasModal(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary-hover"
            >
              <Plus className="h-4 w-4" />
              Add Nickname
            </button>
          )
        }
      />

      {/* Sub-tabs */}
      <div className="inline-flex rounded-xl border border-border bg-card p-1">
        <button
          type="button"
          onClick={() => setSubTab("catalog")}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
            subTab === "catalog"
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          Stock Catalog ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("memory")}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
            subTab === "memory"
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Brain className="h-3.5 w-3.5 text-primary" />
          Merchant Memory ({aliases.length})
        </button>
      </div>

      {subTab === "memory" ? (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={aliasSearch}
              onChange={(e) => setAliasSearch(e.target.value)}
              placeholder="Search nickname or item..."
              className="h-11 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-base text-foreground focus:border-primary focus:outline-none sm:text-sm"
            />
          </div>

          {aliasesLoading ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              Loading merchant memory...
            </div>
          ) : filteredAliases.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center">
              <Brain className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium text-foreground">
                No saved nicknames yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                When you remap an item during order review or add a shortcut
                here, VyapaarAI remembers it.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border bg-card">
              {filteredAliases.map((alias) => (
                <div
                  key={alias.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                        {alias.raw_alias}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="font-semibold text-foreground">
                        {alias.canonical_name || `SKU #${alias.inventory_item_id}`}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                      {typeof alias.confidence_score === "number" && (
                        <span>
                          Confidence: {Math.round(alias.confidence_score * 100)}%
                        </span>
                      )}
                      {typeof alias.usage_count === "number" && (
                        <span>Used {alias.usage_count}×</span>
                      )}
                      {alias.last_used_at && (
                        <span>
                          Last used{" "}
                          {new Date(alias.last_used_at).toLocaleDateString(
                            "en-IN"
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        type: "alias",
                        id: alias.id,
                        name: alias.raw_alias,
                      })
                    }
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                    title="Delete nickname"
                    aria-label={`Delete nickname ${alias.raw_alias}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, name, brand, subcategory, or alias..."
              className="h-11 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-base text-foreground focus:border-primary focus:outline-none sm:text-sm"
            />
          </div>

          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
                Loading inventory...
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">
                <p>No inventory items found.</p>
                <button
                  type="button"
                  onClick={handleLoadStarterSkus}
                  className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover"
                >
                  Load Starter Kirana SKUs
                </button>
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground">
                        {item.canonical_name}
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                        {item.sku} · {item.category}
                        {item.subcategory ? ` › ${item.subcategory}` : ""}
                      </div>
                      {(item.brand || item.pack_sizes) && (
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {[item.brand, item.pack_sizes].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </div>
                    <div className="text-right font-bold tabular-nums text-foreground">
                      ₹{item.unit_price.toFixed(2)}/{item.unit}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium tabular-nums text-foreground">
                      Stock: {item.stock_qty} {item.unit}
                      {item.expiry_date ? ` · Exp: ${item.expiry_date}` : ""}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleQuickRestock(item, 5)}
                        className="inline-flex min-h-[44px] items-center rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-muted"
                      >
                        +5 {item.unit}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingItem({ ...item })}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground"
                        aria-label={`Edit ${item.canonical_name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            type: "sku",
                            id: item.id,
                            name: item.canonical_name,
                          })
                        }
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${item.canonical_name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="card-elevated hidden overflow-x-auto rounded-xl border border-border bg-card md:block">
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
                        {item.brand ? ` · ${item.brand}` : ""}
                      </div>
                      {item.pack_sizes && (
                        <div className="text-xs text-muted-foreground/80">
                          Packs: {item.pack_sizes}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      <div>{item.category}</div>
                      {item.subcategory && (
                        <div className="text-muted-foreground/80">{item.subcategory}</div>
                      )}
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
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQuickRestock(item, 5)}
                          className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted"
                          title="Quick restock +5"
                        >
                          +5
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingItem({ ...item })}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                          title="Edit SKU"
                          aria-label={`Edit ${item.canonical_name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              type: "sku",
                              id: item.id,
                              name: item.canonical_name,
                            })
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                          title="Delete SKU"
                          aria-label={`Delete ${item.canonical_name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
        </>
      )}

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
      {/* Edit SKU Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEditSku}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Edit SKU ({editingItem.sku})
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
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
                  value={editingItem.canonical_name}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      canonical_name: e.target.value,
                    })
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Price (₹)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  required
                  value={editingItem.unit_price}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      unit_price: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base tabular-nums focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Stock Qty ({editingItem.unit})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  required
                  value={editingItem.stock_qty}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      stock_qty: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base tabular-nums focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Low Stock Alert
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  value={editingItem.low_stock_threshold}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      low_stock_threshold: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base tabular-nums focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Expiry Date
                </label>
                <input
                  type="date"
                  value={editingItem.expiry_date || ""}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      expiry_date: e.target.value || undefined,
                    })
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Nickname (Alias) Modal */}
      {showAddAliasModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateAlias}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Add Merchant Nickname
              </h3>
              <button
                type="button"
                onClick={() => setShowAddAliasModal(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Customer-Written Nickname
                </label>
                <input
                  required
                  value={newAliasRaw}
                  onChange={(e) => setNewAliasRaw(e.target.value)}
                  placeholder="e.g. chini, doodh, choti gold"
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Maps to Inventory Item
                </label>
                <select
                  required
                  value={newAliasSkuId}
                  onChange={(e) => setNewAliasSkuId(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-2.5 text-base focus:border-primary focus:outline-none sm:text-sm"
                >
                  <option value="">Select catalog item...</option>
                  {items.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.canonical_name} (₹{inv.unit_price}/{inv.unit})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddAliasModal(false)}
                className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Save Nickname
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.type === "alias"
            ? "Delete Merchant Nickname?"
            : "Delete Inventory SKU?"
        }
        description={
          deleteTarget?.type === "alias"
            ? `Remove "${deleteTarget.name}" from Merchant Memory? Future orders won't auto-match this nickname.`
            : `Remove "${deleteTarget?.name}" from your store catalog?`
        }
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

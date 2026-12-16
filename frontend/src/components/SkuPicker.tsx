"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import type { InventoryItem } from "@/types/vyapaar";

interface SkuPickerProps {
  inventory: InventoryItem[];
  selectedId: number | null;
  rawText: string;
  onSelect: (inventoryItemId: number | null) => void;
  onAddNewSku?: (suggestedName: string) => void;
}

export function SkuPicker({
  inventory,
  selectedId,
  rawText,
  onSelect,
  onAddNewSku,
}: SkuPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedItem = inventory.find((i) => i.id === selectedId) || null;

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const filtered = inventory.filter((inv) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      inv.canonical_name.toLowerCase().includes(q) ||
      inv.sku.toLowerCase().includes(q) ||
      inv.category.toLowerCase().includes(q)
    );
  });

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-base text-foreground focus:border-primary focus:outline-none sm:min-h-[38px] sm:text-sm"
      >
        <span className="truncate">
          {selectedItem
            ? `${selectedItem.canonical_name} (₹${selectedItem.unit_price}/${selectedItem.unit})`
            : `-- Unmapped (${rawText}) --`}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1 overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          <div className="border-b border-border p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search item, SKU, category..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-2.5 text-base text-foreground focus:border-primary focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-border/60">
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                setOpen(false);
                setQuery("");
              }}
              className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs text-muted-foreground hover:bg-muted"
            >
              <span>-- Keep Unmapped ({rawText}) --</span>
              {selectedId === null && <Check className="h-3.5 w-3.5 text-primary" />}
            </button>

            {filtered.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => {
                  onSelect(inv.id);
                  setOpen(false);
                  setQuery("");
                }}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs hover:bg-muted ${
                  selectedId === inv.id ? "bg-success-bg/60" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-foreground">
                    {inv.canonical_name}
                  </div>
                  <div className="text-[11px] tabular-nums text-muted-foreground">
                    ₹{inv.unit_price}/{inv.unit} · Stock: {inv.stock_qty}{" "}
                    {inv.unit}
                  </div>
                </div>
                {selectedId === inv.id && (
                  <Check className="h-4 w-4 shrink-0 text-primary" />
                )}
              </button>
            ))}

            {filtered.length === 0 && (
              <div className="px-3 py-3 text-center text-xs text-muted-foreground">
                No matching SKUs found.
              </div>
            )}
          </div>

          {onAddNewSku && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddNewSku(query.trim() || rawText);
              }}
              className="flex w-full items-center gap-1.5 border-t border-border bg-muted/50 px-3 py-2.5 text-xs font-semibold text-primary hover:bg-muted"
            >
              <Plus className="h-3.5 w-3.5" />
              Add &ldquo;{query.trim() || rawText}&rdquo; as New SKU
            </button>
          )}
        </div>
      )}
    </div>
  );
}

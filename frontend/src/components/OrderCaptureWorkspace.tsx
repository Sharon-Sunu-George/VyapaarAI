"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  MessageSquareText,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  ConfidenceLevel,
  Customer,
  InventoryItem,
  Order,
  PaymentMode,
} from "@/types/vyapaar";

interface EditableRow {
  raw_text: string;
  inventory_item_id: number | null;
  matched_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  confidence: ConfidenceLevel;
  was_corrected: boolean;
}

interface OrderCaptureWorkspaceProps {
  onConfirmed: (msg: string) => void;
  onToast: (msg: string) => void;
}

const SAMPLE_ORDERS = [
  {
    label: "Daily Staples",
    text: "2kg chini, 1 amul butter 100g, 5 maggi, 2 choti gold",
  },
  {
    label: "Atta & Dairy",
    text: "1 ashirwad 5kg, 2 500ml doodh, 1 fortune tel",
  },
];

export function OrderCaptureWorkspace({
  onConfirmed,
  onToast,
}: OrderCaptureWorkspaceProps) {
  const [rawText, setRawText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [step, setStep] = useState<
    "idle" | "extracting" | "matching" | "review"
  >("idle");

  const [extractedOrder, setExtractedOrder] = useState<Order | null>(null);
  const [extractedText, setExtractedText] = useState("");
  const [rows, setRows] = useState<EditableRow[]>([]);

  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("cash");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([api.listInventory(), api.listCustomers()])
      .then(([inv, cust]) => {
        setInventory(inv);
        setCustomers(cust);
      })
      .catch(() => {
        // ignore initial load error
      });
  }, []);

  function handleFileChange(file: File | null) {
    setSelectedFile(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (file) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      handleFileChange(file);
    } else if (file) {
      onToast("Please upload a valid image file (PNG, JPG, WEBP).");
    }
  }

  async function handleExtract() {
    if (!rawText.trim() && !selectedFile) {
      onToast("Paste an order message or upload a parchi image.");
      return;
    }

    setStep("extracting");
    try {
      const timer = window.setTimeout(() => setStep("matching"), 350);
      const res = await api.extractOrder({
        rawText: rawText.trim() || undefined,
        file: selectedFile,
        customerId,
      });
      window.clearTimeout(timer);

      setExtractedOrder(res.order);
      setExtractedText(res.extracted_text);
      setRows(
        res.order.items.map((it) => ({
          raw_text: it.raw_text,
          inventory_item_id: it.inventory_item_id,
          matched_name: it.matched_name,
          quantity: it.quantity,
          unit: it.unit,
          unit_price: it.unit_price,
          confidence: it.confidence,
          was_corrected: it.was_corrected,
        }))
      );
      setStep("review");
    } catch (err) {
      setStep("idle");
      onToast(err instanceof Error ? err.message : "Extraction failed.");
    }
  }

  function handleRemapItem(rowIdx: number, invIdStr: string) {
    const invId = invIdStr ? Number(invIdStr) : null;
    const inv = inventory.find((i) => i.id === invId);
    setRows((prev) =>
      prev.map((r, idx) => {
        if (idx !== rowIdx) return r;
        if (!inv) {
          return {
            ...r,
            inventory_item_id: null,
            was_corrected: true,
          };
        }
        return {
          ...r,
          inventory_item_id: inv.id,
          matched_name: inv.canonical_name,
          unit: inv.unit,
          unit_price: inv.unit_price,
          confidence: "high",
          was_corrected: true,
        };
      })
    );
  }

  function updateRow(rowIdx: number, patch: Partial<EditableRow>) {
    setRows((prev) =>
      prev.map((r, idx) => (idx === rowIdx ? { ...r, ...patch } : r))
    );
  }

  function addEmptyRow() {
    setRows((prev) => [
      ...prev,
      {
        raw_text: "manual item",
        inventory_item_id: null,
        matched_name: "",
        quantity: 1,
        unit: "pcs",
        unit_price: 0,
        confidence: "high",
        was_corrected: false,
      },
    ]);
  }

  function removeRow(rowIdx: number) {
    setRows((prev) => prev.filter((_, idx) => idx !== rowIdx));
  }

  const grandTotal = rows.reduce(
    (sum, r) => sum + Number(r.quantity || 0) * Number(r.unit_price || 0),
    0
  );

  async function handleConfirm() {
    if (!extractedOrder) return;
    if (rows.length === 0) {
      onToast("Add at least one item before confirming.");
      return;
    }
    if (paymentMode === "udhaar" && !customerId) {
      onToast("Select a Khata customer for Udhaar payment.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.confirmOrder(extractedOrder.id, {
        customer_id: customerId,
        payment_mode: paymentMode,
        items: rows.map((r) => ({
          raw_text: r.raw_text,
          inventory_item_id: r.inventory_item_id,
          matched_name: r.matched_name || r.raw_text,
          quantity: Number(r.quantity) || 1,
          unit: r.unit || "pcs",
          unit_price: Number(r.unit_price) || 0,
          was_corrected: r.was_corrected,
        })),
      });

      const learnedMsg =
        res.aliases_learned > 0
          ? `Order ${res.order.order_number} confirmed & ${res.aliases_learned} new alias${
              res.aliases_learned > 1 ? "es" : ""
            } learned.`
          : `Order ${res.order.order_number} confirmed.`;

      setStep("idle");
      setExtractedOrder(null);
      setRawText("");
      handleFileChange(null);
      setRows([]);
      onConfirmed(learnedMsg);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to confirm order.");
    } finally {
      setSubmitting(false);
    }
  }

  if (step === "review" && extractedOrder) {
    return (
      <div className="space-y-5 animate-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Verify &amp; Confirm Order
            </h1>
            <p className="text-sm text-muted-foreground">
              Review AI-matched items. Remapping any item teaches Merchant Memory.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setStep("idle")}
            className="h-10 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Start Over
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Source Parchi / Text */}
          <div className="card-elevated rounded-xl border border-border bg-card p-5 lg:col-span-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {previewUrl ? (
                <ImageIcon className="h-4 w-4 text-primary" />
              ) : (
                <FileText className="h-4 w-4 text-primary" />
              )}
              Original Input
            </h2>
            {previewUrl && (
              <div className="mt-3 overflow-hidden rounded-lg border border-border bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Uploaded parchi"
                  className="max-h-72 w-full object-contain"
                />
              </div>
            )}
            <div className="mt-3 whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm text-foreground">
              {extractedText}
            </div>
          </div>

          {/* Right: Editable Ledger Table */}
          <div className="card-elevated rounded-xl border border-border bg-card p-5 lg:col-span-8">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Structured Ledger ({rows.length} items)
              </h2>
              <button
                type="button"
                onClick={addEmptyRow}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Row
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    <th className="pb-2.5 pr-3">Catalog Match</th>
                    <th className="w-20 px-2 pb-2.5">Qty</th>
                    <th className="w-20 px-2 pb-2.5">Unit</th>
                    <th className="w-24 px-2 pb-2.5">Rate (₹)</th>
                    <th className="w-24 px-2 pb-2.5 text-right">Total</th>
                    <th className="w-10 pb-2.5 pl-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row, idx) => {
                    const needsAttention =
                      row.confidence === "medium" || row.confidence === "low";
                    const lineTotal =
                      Number(row.quantity || 0) * Number(row.unit_price || 0);
                    return (
                      <tr
                        key={idx}
                        className={needsAttention ? "bg-amber-50/50" : undefined}
                      >
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            {needsAttention ? (
                              <span title={`Confidence: ${row.confidence}`}>
                                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                              </span>
                            ) : (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                            )}
                            <select
                              value={row.inventory_item_id ?? ""}
                              onChange={(e) =>
                                handleRemapItem(idx, e.target.value)
                              }
                              className="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                            >
                              <option value="">
                                -- Unmapped ({row.raw_text}) --
                              </option>
                              {inventory.map((inv) => (
                                <option key={inv.id} value={inv.id}>
                                  {inv.canonical_name} (₹{inv.unit_price}/{inv.unit})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="mt-1 pl-6 text-xs text-muted-foreground">
                            Raw: &ldquo;{row.raw_text}&rdquo;
                          </div>
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            type="number"
                            min="0.1"
                            step="0.1"
                            value={row.quantity}
                            onChange={(e) =>
                              updateRow(idx, {
                                quantity: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="h-9 w-full rounded-lg border border-border bg-card px-2 text-sm tabular-nums focus:border-primary focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            type="text"
                            value={row.unit}
                            onChange={(e) =>
                              updateRow(idx, { unit: e.target.value })
                            }
                            className="h-9 w-full rounded-lg border border-border bg-card px-2 text-sm focus:border-primary focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={row.unit_price}
                            onChange={(e) =>
                              updateRow(idx, {
                                unit_price: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="h-9 w-full rounded-lg border border-border bg-card px-2 text-sm tabular-nums focus:border-primary focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-2.5 text-right font-medium tabular-nums">
                          ₹{lineTotal.toFixed(2)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeRow(idx)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Footer Controls */}
            <div className="mt-5 flex flex-col gap-4 border-t border-border pt-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-wrap gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground">
                    Customer
                  </label>
                  <select
                    value={customerId ?? ""}
                    onChange={(e) =>
                      setCustomerId(
                        e.target.value ? Number(e.target.value) : null
                      )
                    }
                    className="mt-1 h-10 rounded-lg border border-border bg-card px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">Walk-in Customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Bal: ₹{c.current_balance})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground">
                    Payment Mode
                  </label>
                  <div className="mt-1 flex rounded-lg border border-border bg-muted p-0.5">
                    {(["cash", "upi", "udhaar"] as PaymentMode[]).map(
                      (mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setPaymentMode(mode)}
                          className={`h-9 rounded-md px-3 text-xs font-medium uppercase tracking-wide transition-colors ${
                            paymentMode === mode
                              ? "bg-card text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {mode}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">
                    Grand Total
                  </div>
                  <div className="text-xl font-semibold tabular-nums text-foreground">
                    ₹{grandTotal.toFixed(2)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={submitting}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Confirm &amp; Update Ledger
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const hasValidInput = Boolean(rawText.trim() || selectedFile);
  const isProcessing = step === "extracting" || step === "matching";

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Compact Premium Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-primary">
            <Sparkles className="h-3 w-3" />
            AI-Powered Order Capture
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            New Order Capture
          </h1>
          <p className="text-sm text-muted-foreground">
            Convert informal WhatsApp Hinglish messages or handwritten parchi
            photos into verified bills.
          </p>
        </div>
      </div>

      {/* Balanced 2-Column Input Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* WhatsApp / Hinglish Text Input Card */}
        <div className="card-elevated flex flex-col justify-between rounded-xl border border-border bg-card p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-primary">
                  <MessageSquareText className="h-4 w-4" />
                </span>
                <div>
                  <label
                    htmlFor="order-text"
                    className="block text-sm font-semibold text-foreground"
                  >
                    WhatsApp / Hinglish Text
                  </label>
                  <span className="text-xs text-muted-foreground">
                    Paste customer chat or type shorthand items
                  </span>
                </div>
              </div>
              {rawText && (
                <button
                  type="button"
                  onClick={() => setRawText("")}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
              )}
            </div>

            <textarea
              id="order-text"
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="e.g., 2kg chini, 1 amul butter 100g, 5 maggi, 2 choti gold"
              className="mt-4 w-full rounded-xl border border-border bg-background p-3.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>

          {/* Clickable Sample Order Chips */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Try sample:
            </span>
            {SAMPLE_ORDERS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => setRawText(sample.text)}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-emerald-100/80"
              >
                <Sparkles className="h-3 w-3" />
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        {/* Handwritten Parchi / Screenshot Upload Card */}
        <div className="card-elevated flex flex-col justify-between rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-foreground">
              <ImageIcon className="h-4 w-4" />
            </span>
            <div>
              <span className="block text-sm font-semibold text-foreground">
                Handwritten Parchi / Screenshot
              </span>
              <span className="text-xs text-muted-foreground">
                Drag &amp; drop or capture a photo of the paper bill
              </span>
            </div>
          </div>

          {selectedFile && previewUrl ? (
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Parchi preview"
                    className="h-14 w-14 shrink-0 rounded-lg border border-border bg-card object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {(selectedFile.size / 1024).toFixed(1)} KB · Ready for OCR
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleFileChange(null)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-destructive"
                  title="Remove image"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`mt-4 flex flex-1 min-h-[164px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                isDragging
                  ? "border-primary bg-emerald-50/50"
                  : "border-border bg-background hover:border-primary/50"
              }`}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-card shadow-sm">
                <Upload className="h-5 w-5 text-primary" />
              </span>
              <span className="mt-3 text-sm font-medium text-foreground">
                Drop parchi image here, or click to browse
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                Supports PNG, JPG, WEBP up to 10MB
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) =>
                  handleFileChange(e.target.files?.[0] ?? null)
                }
              />
            </label>
          )}
        </div>
      </div>

      {/* AI Merchant Memory & Primary Action Bar */}
      <div className="card-elevated flex flex-col gap-4 rounded-xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/60 via-card to-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 sm:items-center">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            {isProcessing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Brain className="h-4 w-4" />
            )}
          </span>
          <div>
            <div className="text-sm font-semibold text-foreground">
              {step === "extracting"
                ? "Extracting order items..."
                : step === "matching"
                ? "Matching against Merchant Memory..."
                : "AI Merchant Memory Active"}
            </div>
            <p className="text-xs text-muted-foreground">
              {isProcessing
                ? "Resolving quantities, units, and catalog SKUs."
                : "Previously learned Hinglish aliases automatically map to your store catalog."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExtract}
          disabled={!hasValidInput || isProcessing}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white shadow-sm transition-all hover:bg-primary-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isProcessing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {isProcessing ? "Parsing..." : "Parse Order"}
        </button>
      </div>
    </div>
  );
}

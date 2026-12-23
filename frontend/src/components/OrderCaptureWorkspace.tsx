"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  MessageSquareText,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import type { PrintSlipData } from "@/components/PrintSlipModal";
import { SkuPicker } from "@/components/SkuPicker";
import { api } from "@/lib/api";
import { compressImageToBase64 } from "@/lib/image";
import type {
  ConfidenceLevel,
  Customer,
  InventoryItem,
  MerchantAlias,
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
  matchSource?: "memory" | "inventory" | "unmatched";
  was_corrected: boolean;
}

interface OrderCaptureWorkspaceProps {
  isActive?: boolean;
  onConfirmed: (msg: string, slip?: PrintSlipData) => void;
  onToast: (msg: string) => void;
  initialOrder?: Order | null;
  onClearInitialOrder?: () => void;
}

const DRAFT_STORAGE_KEY = "vyapaar_active_order_draft";

function stripQtyUnitPrefix(raw: string): string {
  return raw
    .replace(
      /^\s*\d+(?:\.\d+)?\s*(?:kg|kilo|kgs|g|gm|gms|gram|grams|l|ltr|litre|liter|ml|pcs|pc|piece|pieces|pkt|pkts|packet|packets|pack|box|dozen|dz|bori|peti|tin|bottle|btl|jar|can|bag|pouches|pouch|bundle|dabba)?\b\s*(?:of\s+)?/i,
      ""
    )
    .trim();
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
  isActive = true,
  onConfirmed,
  onToast,
  initialOrder,
  onClearInitialOrder,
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
  const [aliases, setAliases] = useState<MerchantAlias[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [customerType, setCustomerType] = useState<"offline" | "online">(
    "offline"
  );
  const [onlinePhone, setOnlinePhone] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");

  const [paymentMode, setPaymentMode] = useState<PaymentMode>("cash");
  const [upiId, setUpiId] = useState("vyapaarai.store@okaxis");
  const [editingUpi, setEditingUpi] = useState(false);
  const [cashReceived, setCashReceived] = useState("");
  const [udhaarLeft, setUdhaarLeft] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [confirmStartOver, setConfirmStartOver] = useState(false);
  const [newSkuModalRowIdx, setNewSkuModalRowIdx] = useState<number | null>(
    null
  );
  const [newSkuForm, setNewSkuForm] = useState({
    canonical_name: "",
    sku: "",
    unit: "pcs",
    unit_price: "",
    stock_qty: "20",
  });

  useEffect(() => {
    if (initialOrder) {
      setExtractedOrder(initialOrder);
      setExtractedText(initialOrder.raw_input_ref || "");
      setCustomerId(initialOrder.customer_id);
      setPaymentMode(initialOrder.payment_mode || "cash");
      setRows(
        initialOrder.items.map((it) => ({
          raw_text: it.raw_text,
          inventory_item_id: it.inventory_item_id,
          matched_name: it.matched_name,
          quantity: it.quantity,
          unit: it.unit,
          unit_price: it.unit_price,
          confidence: it.confidence,
          matchSource: it.inventory_item_id ? "inventory" : "unmatched",
          was_corrected: it.was_corrected,
        }))
      );
      setStep("review");
      setDraftHydrated(true);
      return;
    }

    try {
      const saved = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const d = JSON.parse(saved);
        if (typeof d.rawText === "string") setRawText(d.rawText);
        if (d.step === "review" && d.extractedOrder) {
          setExtractedOrder(d.extractedOrder);
          setExtractedText(d.extractedText || "");
          setRows(Array.isArray(d.rows) ? d.rows : []);
          setCustomerId(d.customerId ?? null);
          setCustomerType(d.customerType === "online" ? "online" : "offline");
          setOnlinePhone(d.onlinePhone || "");
          setDeliveryNote(d.deliveryNote || "");
          setPaymentMode(d.paymentMode || "cash");
          setCashReceived(d.cashReceived || "");
          setUdhaarLeft(d.udhaarLeft || "");
          setStep("review");
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setDraftHydrated(true);
    }
  }, [initialOrder]);

  useEffect(() => {
    if (!draftHydrated) return;
    if (step === "extracting" || step === "matching") return;
    try {
      if (step === "idle" && !rawText.trim()) {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        return;
      }
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          rawText,
          step,
          extractedOrder,
          extractedText,
          rows,
          customerId,
          customerType,
          onlinePhone,
          deliveryNote,
          paymentMode,
          cashReceived,
          udhaarLeft,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [
    draftHydrated,
    rawText,
    step,
    extractedOrder,
    extractedText,
    rows,
    customerId,
    customerType,
    onlinePhone,
    deliveryNote,
    paymentMode,
    cashReceived,
    udhaarLeft,
  ]);

  useEffect(() => {
    if (!isActive) return;
    Promise.all([api.listInventory(), api.listAliases(), api.listCustomers()])
      .then(([inv, al, cust]) => {
        setInventory(inv);
        setAliases(al);
        setCustomers(cust);
      })
      .catch(() => {
        // ignore initial load error
      });
  }, [isActive]);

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

    setExtractError(null);
    setStep("extracting");
    try {
      let imageBase64: string | undefined;
      let imageMimeType: string | undefined;
      if (selectedFile) {
        const compressed = await compressImageToBase64(selectedFile, 1280, 0.8);
        imageBase64 = compressed.base64;
        imageMimeType = compressed.mimeType;
      }

      setStep("matching");
      // Try backend first (uses Adaption -> Gemini -> Merchant Memory) for text orders;
      // fall back to Next.js /api/ai/extract (Gemini -> offline parser) if backend is unavailable.
      if (!selectedFile && rawText.trim()) {
        try {
          const backendRes = await api.extractOrder({
            rawText: rawText.trim(),
            customerId,
          });
          const mappedRows: EditableRow[] = backendRes.order.items.map((it) => ({
            raw_text: it.raw_text,
            inventory_item_id: it.inventory_item_id,
            matched_name: it.matched_name,
            quantity: it.quantity || 1,
            unit: it.unit || "pcs",
            unit_price: it.unit_price || 0,
            confidence: it.confidence || "medium",
            was_corrected: it.was_corrected,
          }));
          setExtractedOrder(backendRes.order);
          setExtractedText(backendRes.extracted_text || rawText);
          setRows(mappedRows);
          setStep("review");
          return;
        } catch {
          // Backend unreachable or failed; fall back to /api/ai/extract
        }
      }

      const aiRes = await fetch("/api/ai/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: rawText.trim() || undefined,
          imageBase64,
          imageMimeType,
          inventory,
          aliases,
        }),
      });

      const rawBody = await aiRes.text();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let aiData: any = {};
      try {
        aiData = JSON.parse(rawBody);
      } catch {
        throw new Error(
          `AI extraction failed (${aiRes.status}): ${rawBody.slice(0, 120)}`,
        );
      }
      if (!aiRes.ok) {
        throw new Error(
          (typeof aiData?.error === "string" && aiData.error) ||
            `AI extraction failed (${aiRes.status}).`,
        );
      }

      if (aiData.fallbackUsed && aiData.fallbackReason) {
        onToast(aiData.fallbackReason);
      }

      const invById = new Map(inventory.map((inv) => [inv.id, inv]));
      const parsedRows: EditableRow[] = (aiData.items || []).map(
        (it: {
          rawText: string;
          matchedSkuId: number | null;
          itemName: string;
          quantity: number;
          unit: string;
          unitPrice: number;
          confidence: ConfidenceLevel;
          matchSource?: "memory" | "inventory" | "unmatched";
        }) => {
          const matchedInv =
            it.matchedSkuId != null ? invById.get(it.matchedSkuId) : undefined;
          return {
            raw_text: it.rawText,
            inventory_item_id: it.matchedSkuId ?? null,
            matched_name: matchedInv?.canonical_name || it.itemName,
            quantity: it.quantity || 1,
            unit: matchedInv?.unit || it.unit || "pcs",
            unit_price: matchedInv ? matchedInv.unit_price : it.unitPrice || 0,
            confidence: it.confidence || "medium",
            matchSource:
              it.matchSource || (it.matchedSkuId ? "inventory" : "unmatched"),
            was_corrected: false,
          };
        }
      );

      // Create draft order in backend if available, otherwise use local draft
      let draftOrder: Order = {
        id: Date.now(),
        order_number: `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-AI`,
        customer_id: customerId,
        customer_name: null,
        source_type: selectedFile ? "image_parchi" : "text_paste",
        raw_input_ref: aiData.extractedText || rawText,
        status: "pending_review",
        payment_mode: paymentMode,
        total_amount: parsedRows.reduce(
          (s, r) => s + r.quantity * r.unit_price,
          0
        ),
        created_at: new Date().toISOString(),
        items: [],
      };

      try {
        const backendRes = await api.extractOrder({
          rawText: aiData.extractedText || rawText.trim() || undefined,
          customerId,
        });
        draftOrder = backendRes.order;
      } catch {
        // Backend optional when running standalone on Vercel
      }

      setExtractedOrder(draftOrder);
      setExtractedText(aiData.extractedText || rawText);
      setRows(parsedRows);
      setStep("review");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Extraction failed.";
      setStep("idle");
      setExtractError(msg);
      onToast(msg);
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
          matchSource: "inventory",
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

  const selectedCustomer = customers.find((c) => c.id === customerId) || null;
  const parsedUdhaarLeft =
    udhaarLeft === "" ? grandTotal : parseFloat(udhaarLeft) || 0;
  const addedToUdhaar = Math.min(grandTotal, Math.max(0, parsedUdhaarLeft));
  const paidNowNum = Math.max(0, grandTotal - addedToUdhaar);
  const cashReceivedNum = parseFloat(cashReceived) || 0;
  const changeToReturn = Math.max(0, cashReceivedNum - grandTotal);

  const upiUri = `upi://pay?pa=${encodeURIComponent(
    upiId
  )}&pn=${encodeURIComponent("VyapaarAI Kirana")}&am=${grandTotal.toFixed(
    2
  )}&cu=INR&tn=${encodeURIComponent(
    `Bill ${extractedOrder?.order_number || "ORDER"}`
  )}`;

  async function handleCreateInlineCustomer() {
    if (!newCustName.trim()) {
      onToast("Enter customer name.");
      return;
    }
    try {
      const created = await api.createCustomer({
        name: newCustName.trim(),
        phone: newCustPhone.trim(),
        credit_limit: 5000,
      });
      setCustomers((prev) => [created, ...prev]);
      setCustomerId(created.id);
      setShowNewCustomer(false);
      setNewCustName("");
      setNewCustPhone("");
      onToast(`Added ${created.name} to Khata.`);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Failed to create customer."
      );
    }
  }

  function buildSlipData(
    orderNumber?: string,
    deliveryOtp?: string
  ): PrintSlipData {
    return {
      orderNumber:
        orderNumber || extractedOrder?.order_number || "ORD-PREVIEW",
      customerName:
        selectedCustomer?.name ||
        (customerType === "online" ? "Online Customer" : "Walk-in Customer"),
      customerType,
      phone: onlinePhone || selectedCustomer?.phone,
      deliveryNote: customerType === "online" ? deliveryNote : undefined,
      deliveryOtp,
      paymentMode,
      upiUri: paymentMode === "upi" ? upiUri : undefined,
      grandTotal,
      paidNow: paymentMode === "udhaar" ? paidNowNum : grandTotal,
      addedToUdhaar: paymentMode === "udhaar" ? addedToUdhaar : 0,
      items: rows.map((r) => ({
        name: r.matched_name || r.raw_text,
        quantity: Number(r.quantity) || 1,
        unit: r.unit || "pcs",
        unitPrice: Number(r.unit_price) || 0,
        lineTotal:
          Math.round(
            (Number(r.quantity) || 1) * (Number(r.unit_price) || 0) * 100
          ) / 100,
      })),
      createdAt: new Date().toISOString(),
    };
  }

  async function handleConfirm() {
    if (submitting || !extractedOrder) return;
    if (rows.length === 0) {
      onToast("Add at least one item before confirming.");
      return;
    }
    if (paymentMode === "udhaar" && !customerId) {
      onToast("Select or create a Khata customer for Udhaar payment.");
      return;
    }

    setSubmitting(true);
    try {
      let confirmedOrderNumber = extractedOrder.order_number;
      let aliasesLearned = 0;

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
        confirmedOrderNumber = res.order.order_number;
        aliasesLearned = res.aliases_learned;

        if (paymentMode === "udhaar" && customerId && paidNowNum > 0) {
          try {
            await api.settleCustomerPayment(customerId, {
              amount: paidNowNum,
              note: `Partial payment on ${res.order.order_number}`,
            });
          } catch {
            // ignore if offline
          }
        }
      } catch (err) {
        // If backend is unreachable (e.g. standalone Next.js / Vercel), still complete checkout locally
        if (!(err instanceof TypeError)) {
          throw err;
        }
        api.saveOfflineOrder({
          ...extractedOrder,
          customer_id: customerId,
          customer_name: selectedCustomer?.name || "Walk-in Customer",
          status: "confirmed",
          payment_mode: paymentMode,
          total_amount: grandTotal,
          items: rows.map((r, idx) => ({
            id: idx + 1,
            order_id: extractedOrder.id,
            raw_text: r.raw_text,
            inventory_item_id: r.inventory_item_id,
            matched_name: r.matched_name || r.raw_text,
            quantity: Number(r.quantity) || 1,
            unit: r.unit || "pcs",
            unit_price: Number(r.unit_price) || 0,
            line_total:
              Math.round(
                (Number(r.quantity) || 1) * (Number(r.unit_price) || 0) * 100
              ) / 100,
            confidence: r.confidence,
            was_corrected: r.was_corrected,
          })),
        });
        if (paymentMode === "udhaar" && customerId && addedToUdhaar > 0) {
          try {
            const raw = window.localStorage.getItem("vyapaar_customers");
            const list = raw ? JSON.parse(raw) : [];
            const updatedList = list.map((c: Customer) =>
              c.id === customerId
                ? {
                    ...c,
                    current_balance:
                      Math.round((c.current_balance + addedToUdhaar) * 100) /
                      100,
                  }
                : c
            );
            window.localStorage.setItem(
              "vyapaar_customers",
              JSON.stringify(updatedList)
            );
          } catch {
            // ignore storage errors
          }
        }
      }

      // Persist any newly mapped Hinglish phrases into Learned Aliases
      for (const r of rows) {
        if (r.was_corrected && r.inventory_item_id && r.raw_text.trim()) {
          const cleanAlias = stripQtyUnitPrefix(r.raw_text) || r.raw_text.trim();
          await api.createAlias({
            raw_alias: cleanAlias,
            inventory_item_id: r.inventory_item_id,
            canonical_name: r.matched_name,
          });
        }
      }

      // Generate 4-digit Delivery OTP & save Online Delivery Order
      let deliveryOtp: string | undefined;
      if (customerType === "online") {
        deliveryOtp = String(Math.floor(1000 + Math.random() * 9000));
        try {
          const rawOnline = window.localStorage.getItem("vyapaar_online_orders");
          const existingOnline = rawOnline ? JSON.parse(rawOnline) : [];
          const newOnlineOrder = {
            id: Date.now(),
            order_number: confirmedOrderNumber,
            customer_name: selectedCustomer?.name || "Online Customer",
            phone: onlinePhone || selectedCustomer?.phone || "",
            delivery_note: deliveryNote,
            delivery_otp: deliveryOtp,
            delivery_status: "pending_delivery",
            payment_mode: paymentMode,
            total_amount: grandTotal,
            created_at: new Date().toISOString(),
            items: rows.map((r) => ({
              matched_name: r.matched_name || r.raw_text,
              quantity: Number(r.quantity) || 1,
              unit: r.unit || "pcs",
              line_total:
                Math.round(
                  (Number(r.quantity) || 1) * (Number(r.unit_price) || 0) * 100
                ) / 100,
            })),
          };
          window.localStorage.setItem(
            "vyapaar_online_orders",
            JSON.stringify([newOnlineOrder, ...existingOnline])
          );
        } catch {
          // ignore storage errors
        }
      }

      const learnedMsg =
        aliasesLearned > 0
          ? `Order ${confirmedOrderNumber} confirmed & ${aliasesLearned} new alias${
              aliasesLearned > 1 ? "es" : ""
            } learned.`
          : deliveryOtp
          ? `Order ${confirmedOrderNumber} confirmed · Delivery OTP: ${deliveryOtp}`
          : `Order ${confirmedOrderNumber} confirmed.`;

      const slipData = buildSlipData(confirmedOrderNumber, deliveryOtp);
      try {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      setStep("idle");
      setExtractedOrder(null);
      setRawText("");
      handleFileChange(null);
      setRows([]);
      onClearInitialOrder?.();
      onConfirmed(learnedMsg, slipData);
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
            onClick={() => setConfirmStartOver(true)}
            className="min-h-[44px] rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"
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
                Structured Ledger ({rows.length}{" "}
                {rows.length === 1 ? "item" : "items"})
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

            {/* Mobile Stacked Cards */}
            <div className="mt-4 space-y-3 md:hidden">
              {rows.map((row, idx) => {
                const needsAttention =
                  row.confidence === "medium" ||
                  row.confidence === "low" ||
                  row.inventory_item_id === null;
                const lineTotal =
                  Number(row.quantity || 0) * Number(row.unit_price || 0);
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border p-3.5 ${
                      needsAttention
                        ? "border-amber-300 bg-warning-bg/40"
                        : "border-border bg-background"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {row.matchSource === "memory" ? (
                          <span className="rounded-full bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success">
                            Memory Match
                          </span>
                        ) : row.inventory_item_id !== null ? (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">
                            Catalog Match
                          </span>
                        ) : (
                          <span className="rounded-full bg-warning-bg px-2 py-0.5 text-[11px] font-semibold text-warning">
                            Needs Check
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground">
                          Raw: &ldquo;{row.raw_text}&rdquo;
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2">
                      <SkuPicker
                        inventory={inventory}
                        selectedId={row.inventory_item_id}
                        rawText={row.raw_text}
                        onSelect={(id) =>
                          handleRemapItem(idx, id ? String(id) : "")
                        }
                        onAddNewSku={(suggested) => {
                          setNewSkuModalRowIdx(idx);
                          setNewSkuForm({
                            canonical_name: suggested,
                            sku: `SKU-${Date.now().toString().slice(-5)}`,
                            unit: row.unit || "pcs",
                            unit_price: row.unit_price ? String(row.unit_price) : "",
                            stock_qty: "20",
                          });
                        }}
                      />
                      {row.was_corrected && row.inventory_item_id && (
                        <div className="mt-1 text-[11px] font-medium text-primary">
                          Will remember: &ldquo;{row.raw_text}&rdquo; →{" "}
                          {row.matched_name}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground">
                          Qty
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0.1"
                          step="0.1"
                          value={row.quantity === 0 ? "" : row.quantity}
                          onChange={(e) =>
                            updateRow(idx, {
                              quantity:
                                e.target.value === ""
                                  ? 0
                                  : parseFloat(e.target.value),
                            })
                          }
                          className="mt-1 h-11 w-full rounded-lg border border-border bg-card px-2.5 text-base tabular-nums focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground">
                          Unit
                        </label>
                        <input
                          type="text"
                          value={row.unit}
                          onChange={(e) =>
                            updateRow(idx, { unit: e.target.value })
                          }
                          className="mt-1 h-11 w-full rounded-lg border border-border bg-card px-2.5 text-base focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground">
                          Rate (₹)
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.5"
                          value={row.unit_price === 0 ? "" : row.unit_price}
                          onChange={(e) =>
                            updateRow(idx, {
                              unit_price:
                                e.target.value === ""
                                  ? 0
                                  : parseFloat(e.target.value),
                            })
                          }
                          className="mt-1 h-11 w-full rounded-lg border border-border bg-card px-2.5 text-base tabular-nums focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="mt-2 text-right text-sm font-bold tabular-nums text-foreground">
                      Line Total: ₹{lineTotal.toFixed(2)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 hidden overflow-x-hidden md:block">
              <table className="w-full table-fixed text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    <th className="pb-2.5 pr-2">Catalog Match</th>
                    <th className="w-16 px-1.5 pb-2.5 text-center">Qty</th>
                    <th className="w-16 px-1.5 pb-2.5 text-center">Unit</th>
                    <th className="w-20 px-1.5 pb-2.5 text-center">Rate (₹)</th>
                    <th className="w-24 px-1.5 pb-2.5 text-right">Total</th>
                    <th className="w-9 pb-2.5 pl-1"></th>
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
                        <td className="min-w-0 py-2.5 pr-2">
                          <div className="flex min-w-0 items-center gap-2">
                            {needsAttention ? (
                              <span title={`Confidence: ${row.confidence}`}>
                                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                              </span>
                            ) : (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                            )}
                            <SkuPicker
                              inventory={inventory}
                              selectedId={row.inventory_item_id}
                              rawText={row.raw_text}
                              onSelect={(id) =>
                                handleRemapItem(idx, id ? String(id) : "")
                              }
                              onAddNewSku={(suggested) => {
                                setNewSkuModalRowIdx(idx);
                                setNewSkuForm({
                                  canonical_name: suggested,
                                  sku: `SKU-${Date.now().toString().slice(-5)}`,
                                  unit: row.unit || "pcs",
                                  unit_price: row.unit_price
                                    ? String(row.unit_price)
                                    : "",
                                  stock_qty: "20",
                                });
                              }}
                            />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 pl-6 text-xs text-muted-foreground">
                            <span>Raw: &ldquo;{row.raw_text}&rdquo;</span>
                            {row.matchSource === "memory" ? (
                              <span className="rounded-full bg-success-bg px-2 py-0.5 text-[10px] font-semibold text-success">
                                Memory Match
                              </span>
                            ) : row.inventory_item_id !== null ? (
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">
                                Catalog Match
                              </span>
                            ) : (
                              <span className="rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold text-warning">
                                Needs Check
                              </span>
                            )}
                            {row.was_corrected && row.inventory_item_id && (
                              <span className="font-medium text-primary">
                                Will remember: &ldquo;{row.raw_text}&rdquo; →{" "}
                                {row.matched_name}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0.1"
                            step="0.1"
                            value={row.quantity === 0 ? "" : row.quantity}
                            onChange={(e) =>
                              updateRow(idx, {
                                quantity:
                                  e.target.value === ""
                                    ? 0
                                    : parseFloat(e.target.value),
                              })
                            }
                            className="h-9 w-full min-w-[56px] rounded-lg border border-border bg-card px-2 text-center text-sm tabular-nums [appearance:textfield] focus:border-primary focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            type="text"
                            value={row.unit}
                            onChange={(e) =>
                              updateRow(idx, { unit: e.target.value })
                            }
                            className="h-9 w-full min-w-[56px] rounded-lg border border-border bg-card px-2 text-center text-sm focus:border-primary focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={row.unit_price === 0 ? "" : row.unit_price}
                            onChange={(e) =>
                              updateRow(idx, {
                                unit_price:
                                  e.target.value === ""
                                    ? 0
                                    : parseFloat(e.target.value),
                              })
                            }
                            className="h-9 w-full min-w-[56px] rounded-lg border border-border bg-card px-2 text-center text-sm tabular-nums [appearance:textfield] focus:border-primary focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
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

            {/* Checkout & Payment Controls */}
            <div className="mt-5 space-y-4 border-t border-border pt-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Customer Picker */}
                <div className="space-y-3 rounded-xl border border-border bg-background p-3.5">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Customer
                  </span>

                  <div className="flex items-center gap-2">
                    <select
                      value={
                        customerId !== null
                          ? String(customerId)
                          : customerType === "online"
                          ? "online"
                          : ""
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "") {
                          setCustomerId(null);
                          setCustomerType("offline");
                        } else if (val === "online") {
                          setCustomerId(null);
                          setCustomerType("online");
                        } else {
                          setCustomerId(Number(val));
                          setCustomerType("offline");
                        }
                      }}
                      className="h-9 flex-1 rounded-lg border border-border bg-card px-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                    >
                      <option value="">Walk-in Customer</option>
                      <option value="online">Online Customer</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Bal: ₹{c.current_balance})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setShowNewCustomer((v) => !v)}
                      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-primary" />
                      + New
                    </button>
                  </div>

                  {showNewCustomer && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5">
                      <input
                        type="text"
                        placeholder="Customer Name"
                        value={newCustName}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCreateInlineCustomer();
                          }
                        }}
                        onChange={(e) => setNewCustName(e.target.value)}
                        className="h-8 min-w-[120px] flex-1 rounded-md border border-border bg-card px-2 text-xs focus:border-primary focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Phone"
                        value={newCustPhone}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCreateInlineCustomer();
                          }
                        }}
                        onChange={(e) => setNewCustPhone(e.target.value)}
                        className="h-8 w-28 rounded-md border border-border bg-card px-2 text-xs focus:border-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleCreateInlineCustomer}
                        className="h-8 rounded-md bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover"
                      >
                        Save
                      </button>
                    </div>
                  )}

                  {customerType === "online" && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="WhatsApp / Phone"
                        value={onlinePhone}
                        onChange={(e) => setOnlinePhone(e.target.value)}
                        className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs focus:border-primary focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Delivery note / address"
                        value={deliveryNote}
                        onChange={(e) => setDeliveryNote(e.target.value)}
                        className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs focus:border-primary focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* Payment Mode & Interactive Sub-panel */}
                <div className="space-y-3 rounded-xl border border-border bg-background p-3.5 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Payment Mode
                      </span>
                      {(() => {
                        const src = extractedText || rawText || "";
                        const udhaarMatch = src.match(
                          /\budhaar\s*[:\-]?\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:rs\.?|₹)?/i
                        );
                        if (!udhaarMatch) return null;
                        return (
                          <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                            Note: Udhaar ₹{udhaarMatch[1]}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="flex rounded-lg border border-border bg-card p-0.5">
                      {(["cash", "upi", "udhaar"] as PaymentMode[]).map(
                        (mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setPaymentMode(mode)}
                            className={`h-7 rounded-md px-3 text-xs font-semibold uppercase tracking-wide transition-colors ${
                              paymentMode === mode
                                ? "bg-primary text-white"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {mode}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {paymentMode === "cash" && (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-2.5 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">
                          Cash Received (₹):
                        </span>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          value={cashReceived}
                          onChange={(e) => setCashReceived(e.target.value)}
                          className="h-8 w-24 rounded-md border border-border bg-background px-2 text-xs tabular-nums focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div className="text-right">
                        <span className="text-muted-foreground">Change: </span>
                        <span className="font-bold tabular-nums text-emerald-700">
                          ₹{changeToReturn.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  )}

                  {paymentMode === "upi" && (
                    <div className="flex items-center gap-3.5 rounded-lg border border-emerald-200 bg-card p-3">
                      <div className="shrink-0 rounded-lg border border-border bg-white p-1.5">
                        <QRCodeSVG value={upiUri} size={76} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1 text-xs">
                        <div className="font-bold tabular-nums text-foreground">
                          Pay ₹{grandTotal.toFixed(2)}
                        </div>
                        {editingUpi ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={upiId}
                              onChange={(e) => setUpiId(e.target.value)}
                              className="h-7 w-full rounded border border-border px-2 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => setEditingUpi(false)}
                              className="h-7 rounded bg-primary px-2 text-[11px] font-medium text-white"
                            >
                              Done
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <span className="truncate font-mono">{upiId}</span>
                            <button
                              type="button"
                              onClick={() => setEditingUpi(true)}
                              className="text-[11px] font-medium text-primary hover:underline"
                            >
                              Edit
                            </button>
                          </div>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                          Scan with GPay / PhonePe / Paytm
                        </p>
                      </div>
                    </div>
                  )}

                  {paymentMode === "udhaar" && (
                    <div className="space-y-2.5 rounded-lg border border-amber-200 bg-amber-50/40 p-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={customerId ?? ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCustomerId(val ? Number(val) : null);
                            if (val) setCustomerType("offline");
                          }}
                          className="h-8 min-w-0 flex-1 rounded-md border border-border bg-card px-2 text-xs text-foreground focus:border-primary focus:outline-none"
                        >
                          <option value="">Select Khata Customer...</option>
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} (Bal: ₹{c.current_balance})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setShowNewCustomer((v) => !v)}
                          className="inline-flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 text-xs font-medium text-amber-900 hover:bg-amber-100/60"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          + Add
                        </button>
                      </div>

                      {selectedCustomer && (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">
                              Amount Left to Pay / Add to Udhaar (₹):
                            </span>
                            <input
                              type="number"
                              min="0"
                              max={grandTotal}
                              step="0.5"
                              value={
                                udhaarLeft === ""
                                  ? grandTotal.toFixed(2)
                                  : udhaarLeft
                              }
                              onChange={(e) => setUdhaarLeft(e.target.value)}
                              className="h-7 w-24 rounded border border-border bg-card px-2 text-xs font-semibold tabular-nums"
                            />
                          </div>
                          <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                            <span>Paid Now (Grand Total − Amount Left):</span>
                            <span className="font-medium text-foreground">
                              ₹{paidNowNum.toFixed(2)}
                            </span>
                          </div>
                          <div className="space-y-0.5 border-t border-amber-200/70 pt-2 tabular-nums">
                            <div className="flex justify-between text-muted-foreground">
                              <span>Previous Udhaar:</span>
                              <span>
                                ₹{selectedCustomer.current_balance.toFixed(2)}
                              </span>
                            </div>
                            <div className="flex justify-between text-amber-800">
                              <span>Adding Now:</span>
                              <span>+₹{addedToUdhaar.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between font-bold text-foreground">
                              <span>
                                Total Udhaar in {selectedCustomer.name}&apos;s
                                Name:
                              </span>
                              <span>
                                ₹
                                {(
                                  selectedCustomer.current_balance +
                                  addedToUdhaar
                                ).toFixed(2)}
                              </span>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Grand Total & Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div>
                  <div className="text-xs text-muted-foreground">
                    Grand Total
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-foreground">
                    ₹{grandTotal.toFixed(2)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onConfirmed("Slip preview", buildSlipData())}
                    className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
                  >
                    <Printer className="h-4 w-4" />
                    Preview / Print Slip
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirm}
                    disabled={submitting}
                    className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-primary px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-hover disabled:opacity-50"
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
        <ConfirmDialog
          open={confirmStartOver}
          title="Discard current draft?"
          description="You have an active order draft in review. Starting over will clear these unsaved edits."
          confirmLabel="Discard Draft"
          onConfirm={() => {
            setConfirmStartOver(false);
            try {
              window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
            } catch {
              // ignore
            }
            setStep("idle");
            setExtractedOrder(null);
            setRows([]);
            onClearInitialOrder?.();
          }}
          onCancel={() => setConfirmStartOver(false)}
        />

        {newSkuModalRowIdx !== null && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const created = await api.createInventoryItem({
                    sku: newSkuForm.sku.trim(),
                    canonical_name: newSkuForm.canonical_name.trim(),
                    unit: newSkuForm.unit || "pcs",
                    unit_price: parseFloat(newSkuForm.unit_price) || 0,
                    stock_qty: parseFloat(newSkuForm.stock_qty) || 0,
                  });
                  setInventory((prev) => [created, ...prev]);
                  handleRemapItem(newSkuModalRowIdx, String(created.id));
                  setNewSkuModalRowIdx(null);
                  onToast(`Added ${created.canonical_name} to catalog.`);
                } catch (err) {
                  onToast(
                    err instanceof Error ? err.message : "Failed to add SKU."
                  );
                }
              }}
              className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-foreground">
                  Add New Catalog SKU
                </h3>
                <button
                  type="button"
                  onClick={() => setNewSkuModalRowIdx(null)}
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
                    value={newSkuForm.canonical_name}
                    onChange={(e) =>
                      setNewSkuForm({
                        ...newSkuForm,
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
                    value={newSkuForm.unit_price}
                    onChange={(e) =>
                      setNewSkuForm({
                        ...newSkuForm,
                        unit_price: e.target.value,
                      })
                    }
                    className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base tabular-nums focus:border-primary focus:outline-none sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground">
                    Unit
                  </label>
                  <input
                    required
                    value={newSkuForm.unit}
                    onChange={(e) =>
                      setNewSkuForm({ ...newSkuForm, unit: e.target.value })
                    }
                    className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-primary focus:outline-none sm:text-sm"
                  />
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewSkuModalRowIdx(null)}
                  className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
                >
                  Save &amp; Map
                </button>
              </div>
            </form>
          </div>
        )}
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

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-muted-foreground">
                Samples:
              </span>
              {SAMPLE_ORDERS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => setRawText(sample.text)}
                  className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-muted"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <textarea
              id="order-text"
              rows={6}
              value={rawText}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  if (hasValidInput && !isProcessing) handleExtract();
                }
              }}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="e.g., 2kg chini, 1 amul butter 100g, 5 maggi, 2 choti gold (Ctrl+Enter to parse)"
              className="mt-2.5 w-full rounded-xl border border-border bg-background p-3.5 text-base leading-relaxed text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:text-sm"
            />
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

      {extractError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-destructive/30 bg-red-50 px-4 py-3 text-sm text-destructive"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Order Extraction / OCR Error</p>
              <p className="mt-0.5 text-xs">{extractError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setExtractError(null)}
            className="rounded-lg p-1 hover:bg-red-100"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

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

"use client";

import { useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, LayoutGrid, MessageCircle, PlusCircle, Printer, Smartphone, X } from "lucide-react";
import type { PaymentMode } from "@/types/vyapaar";

export interface SlipItem {
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

export interface PrintSlipData {
  orderNumber: string;
  customerName: string;
  customerType: "offline" | "online";
  phone?: string;
  deliveryNote?: string;
  deliveryOtp?: string;
  paymentMode: PaymentMode;
  upiUri?: string;
  grandTotal: number;
  paidNow: number;
  addedToUdhaar: number;
  items: SlipItem[];
  createdAt: string;
}

interface PrintSlipModalProps {
  slip: PrintSlipData;
  onClose: () => void;
  onNewOrder?: () => void;
  onGoToOverview?: () => void;
}

export function PrintSlipModal({
  slip,
  onClose,
  onNewOrder,
  onGoToOverview,
}: PrintSlipModalProps) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);
  function handleWhatsAppShare() {
    const lines = slip.items
      .map(
        (it) =>
          `• ${it.quantity} ${it.unit} ${it.name} — ₹${it.lineTotal.toFixed(2)}`
      )
      .join("\n");
    const extra =
      slip.paymentMode === "udhaar"
        ? `\nPaid Now: ₹${slip.paidNow.toFixed(2)}\nAdded to Khata: ₹${slip.addedToUdhaar.toFixed(2)}`
        : "";
    const msg = `*VyapaarAI Bazaar Ledger*\nBill: ${slip.orderNumber}\nCustomer: ${slip.customerName} (${slip.customerType.toUpperCase()})\n\n${lines}\n\n*Grand Total: ₹${slip.grandTotal.toFixed(2)}* (${slip.paymentMode.toUpperCase()})${extra}\n\nThank you for shopping with us!`;

    const cleanPhone = (slip.phone || "").replace(/\D/g, "");
    const url = cleanPhone
      ? `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function handlePrintSlip() {
    const slipEl = document.getElementById("print-receipt-slip");
    if (!slipEl) {
      window.print();
      return;
    }

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    const styles = Array.from(
      document.querySelectorAll('link[rel="stylesheet"], style')
    )
      .map((node) => node.outerHTML)
      .join("\n");

    doc.open();
    doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Receipt ${slip.orderNumber}</title>
    ${styles}
    <style>
      @page { size: 80mm auto; margin: 0; }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        height: auto !important;
        min-height: 0 !important;
        overflow: visible !important;
      }
      #print-receipt-slip {
        width: 80mm !important;
        max-width: 80mm !important;
        margin: 0 auto !important;
        padding: 5mm !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        background: #ffffff !important;
      }
    </style>
  </head>
  <body>${slipEl.outerHTML}</body>
</html>`);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        iframe.remove();
      }, 1000);
    }, 150);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        {/* Modal Top Bar (hidden on print) */}
        <div className="no-print flex items-center justify-between border-b border-border px-5 py-3.5">
          <h3 className="text-sm font-bold text-foreground">
            Order Slip Preview
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Receipt Body */}
        <div className="flex-1 overflow-y-auto bg-muted/40 p-5">
          <div
            id="print-receipt-slip"
            className="mx-auto w-full max-w-[340px] rounded-xl border border-border bg-white p-5 font-mono text-xs text-slate-900 shadow-sm"
          >
            {/* Store Header */}
            <div className="text-center">
              <div className="text-sm font-bold tracking-tight">
                VyapaarAI Bazaar Ledger
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Kirana &amp; General Store · India
              </div>
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            {/* Meta */}
            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Slip #:</span>
                <span className="font-semibold">{slip.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span>
                  {new Date(slip.createdAt).toLocaleString("en-IN", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-semibold">
                  {slip.customerName}{" "}
                  <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase">
                    {slip.customerType}
                  </span>
                </span>
              </div>
              {slip.customerType === "online" && slip.phone && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Phone:</span>
                  <span>{slip.phone}</span>
                </div>
              )}
              {slip.customerType === "online" && slip.deliveryNote && (
                <div className="pt-0.5 text-[10px] text-slate-600">
                  Note: {slip.deliveryNote}
                </div>
              )}
              {slip.customerType === "online" && slip.deliveryOtp && (
                <div className="mt-1 flex justify-between rounded bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-900">
                  <span>Delivery OTP:</span>
                  <span className="tracking-widest">{slip.deliveryOtp}</span>
                </div>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            {/* Itemized Table */}
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-dashed border-slate-300 text-left text-slate-500">
                  <th className="pb-1.5 pr-2 font-medium">Item</th>
                  <th className="pb-1.5 pl-2 text-right font-medium whitespace-nowrap">Qty</th>
                  <th className="pb-1.5 pl-2 text-right font-medium whitespace-nowrap">Rate</th>
                  <th className="pb-1.5 pl-2 text-right font-medium whitespace-nowrap">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dotted divide-slate-200">
                {slip.items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="py-1.5 pr-2 font-sans font-medium text-slate-800">
                      {it.name}
                    </td>
                    <td className="py-1.5 pl-2 text-right tabular-nums whitespace-nowrap">
                      {it.quantity} {it.unit}
                    </td>
                    <td className="py-1.5 pl-2 text-right tabular-nums whitespace-nowrap">
                      ₹{it.unitPrice.toFixed(0)}
                    </td>
                    <td className="py-1.5 pl-2 text-right font-semibold tabular-nums whitespace-nowrap">
                      ₹{it.lineTotal.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="my-3 border-t border-dashed border-slate-300" />

            {/* Totals & Payment Summary */}
            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <span className="tabular-nums">
                  ₹{slip.grandTotal.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold">
                <span>Grand Total</span>
                <span className="tabular-nums">
                  ₹{slip.grandTotal.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-500">Payment Mode</span>
                <span className="font-semibold uppercase">
                  {slip.paymentMode}
                </span>
              </div>
              {slip.paymentMode === "udhaar" && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Paid Now</span>
                    <span className="tabular-nums">
                      ₹{slip.paidNow.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold text-amber-700">
                    <span>Added to Khata</span>
                    <span className="tabular-nums">
                      ₹{slip.addedToUdhaar.toFixed(2)}
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Mini UPI QR if UPI */}
            {slip.paymentMode === "upi" && slip.upiUri && (
              <div className="mt-3 flex flex-col items-center border-t border-dashed border-slate-300 pt-3">
                <QRCodeSVG value={slip.upiUri} size={84} />
                <span className="mt-1.5 text-[10px] text-slate-500">
                  Scan to pay ₹{slip.grandTotal.toFixed(2)} via UPI
                </span>
              </div>
            )}

            <div className="mt-4 border-t border-dashed border-slate-300 pt-2.5 text-center text-[10px] text-slate-500">
              Thank you for shopping with us • Powered by VyapaarAI
            </div>
          </div>
        </div>

        {/* Modal Footer Actions (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-end gap-2 border-t border-border bg-card px-5 py-3.5">
          {slip.paymentMode === "udhaar" && (
            <>
              <button
                type="button"
                onClick={() => {
                  const cleanPhone = (slip.phone || "").replace(/\D/g, "");
                  const reminder = `Namaste ${slip.customerName}, your pending Khata balance at VyapaarAI Kirana is ₹${slip.addedToUdhaar.toFixed(
                    2
                  )} added today. Please pay via UPI: vyapaarai.store@okaxis. Thank you!`;
                  window.open(
                    cleanPhone
                      ? `sms:+91${cleanPhone}?body=${encodeURIComponent(reminder)}`
                      : `sms:?body=${encodeURIComponent(reminder)}`,
                    "_blank"
                  );
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
              >
                <Smartphone className="h-3.5 w-3.5" />
                SMS
              </button>
              <button
                type="button"
                onClick={() => {
                  const reminder = `Namaste ${slip.customerName}, your pending Khata balance at VyapaarAI Kirana is ₹${slip.addedToUdhaar.toFixed(
                    2
                  )} added today. Please pay via UPI: vyapaarai.store@okaxis. Thank you!`;
                  navigator.clipboard?.writeText(reminder);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-muted"
          >
            <MessageCircle className="h-4 w-4 text-emerald-600" />
            {slip.paymentMode === "udhaar" ? "Notify Phone" : "Share on WhatsApp"}
          </button>
          <button
            type="button"
            onClick={handlePrintSlip}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover"
          >
            <Printer className="h-4 w-4" />
            Print Slip
          </button>
          {onNewOrder && (
            <button
              type="button"
              onClick={onNewOrder}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-muted"
            >
              <PlusCircle className="h-4 w-4 text-primary" />
              New Order
            </button>
          )}
          {onGoToOverview && (
            <button
              type="button"
              onClick={onGoToOverview}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-muted"
            >
              <LayoutGrid className="h-4 w-4" />
              Go to Overview
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

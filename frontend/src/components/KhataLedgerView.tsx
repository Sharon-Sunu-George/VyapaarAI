"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Copy,
  IndianRupee,
  MessageCircle,
  Search,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { Customer, LedgerTransaction } from "@/types/vyapaar";

interface KhataLedgerViewProps {
  refreshKey: number;
  onToast: (msg: string) => void;
}

export function KhataLedgerView({
  refreshKey,
  onToast,
}: KhataLedgerViewProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [search, setSearch] = useState("");
  const [settleModal, setSettleModal] = useState<Customer | null>(null);
  const [settleAmount, setSettleAmount] = useState("");
  const [settleMode, setSettleMode] = useState<"cash" | "upi">("cash");
  const [settleNote, setSettleNote] = useState("Cash payment received");
  const [expandedTxId, setExpandedTxId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const data = await api.listCustomers();
      setCustomers(data);
      if (data.length > 0 && !selected) {
        selectCustomer(data[0]);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load Khata.");
    } finally {
      setLoading(false);
    }
  }

  async function selectCustomer(c: Customer) {
    setSelected(c);
    try {
      const tx = await api.getCustomerTransactions(c.id);
      setTransactions(tx);
    } catch {
      setTransactions([]);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  async function handleSettle(e: React.FormEvent) {
    e.preventDefault();
    if (!settleModal) return;
    const amt = parseFloat(settleAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      onToast("Enter a valid payment amount.");
      return;
    }
    try {
      const modeTag = settleMode === "upi" ? "[UPI]" : "[Cash]";
      const fullNote = `${modeTag} ${settleNote || "Payment recorded"}`;
      const updated = await api.settleCustomerPayment(settleModal.id, {
        amount: amt,
        note: fullNote,
      });
      setCustomers((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      if (selected?.id === updated.id) {
        setSelected(updated);
        setTransactions((prev) => [
          {
            id: Date.now(),
            customer_id: updated.id,
            order_id: null,
            type: "credit_payment",
            amount: amt,
            note: fullNote,
            created_at: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
      try {
        const raw = window.localStorage.getItem("vyapaar_settlements");
        const list = raw ? JSON.parse(raw) : [];
        window.localStorage.setItem(
          "vyapaar_settlements",
          JSON.stringify([
            ...list,
            { amount: amt, mode: settleMode, created_at: new Date().toISOString() },
          ])
        );
      } catch {
        // ignore storage errors
      }
      setSettleModal(null);
      setSettleAmount("");
      onToast("Payment recorded");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to record payment.");
    }
  }

  function buildReminderText(c: Customer) {
    return `Dear ${c.name}, a repayment of ₹${c.current_balance.toLocaleString(
      "en-IN"
    )} is pending at VyapaarAI Kirana. Please complete your ₹${c.current_balance.toLocaleString(
      "en-IN"
    )} repayment at your earliest convenience. Thank you!`;
  }

  function sendSmsReminder(c: Customer) {
    const msg = buildReminderText(c);
    const txId = Date.now();
    setTransactions((prev) => [
      {
        id: txId,
        customer_id: c.id,
        order_id: null,
        type: "debit_order",
        amount: 0,
        note: `Payment reminder sent to ${c.name}::${msg}`,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    setExpandedTxId(txId);
    onToast(`Payment reminder sent to ${c.name}`);
  }

  const totalReceivable = customers.reduce(
    (sum, c) => sum + c.current_balance,
    0
  );
  const activeUdhaarCount = customers.filter(
    (c) => c.current_balance > 0
  ).length;
  const nearLimitCount = customers.filter(
    (c) => c.credit_limit > 0 && c.current_balance >= c.credit_limit * 0.8
  ).length;

  const filteredCustomers = customers.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Khata / Udhaar Ledger
        </h1>
        <p className="text-sm text-muted-foreground">
          Customer credit balances, transaction history, and quick settlements.
        </p>
      </div>

      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card-elevated rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Total Receivable
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            ₹{totalReceivable.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="card-elevated rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Active Udhaar Customers
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {activeUdhaarCount}
          </div>
        </div>
        <div className="card-elevated rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Near Credit Limit
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-amber-700">
            {nearLimitCount}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Customer List */}
        <div className="card-elevated rounded-xl border border-border bg-card lg:col-span-5">
          <div className="border-b border-border p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer or phone..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="divide-y divide-border">
            {loading ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                Loading customers...
              </div>
            ) : filteredCustomers.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                <Users className="mx-auto mb-2 h-6 w-6" />
                No matching customers.
              </div>
            ) : (
              filteredCustomers.map((c) => {
                const initials = c.name
                  .split(" ")
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();
                return (
                  <div
                    key={c.id}
                    onClick={() => selectCustomer(c)}
                    className={`flex cursor-pointer items-center justify-between px-4 py-3 transition-colors hover:bg-muted/60 ${
                      selected?.id === c.id ? "bg-muted" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-primary">
                        {initials}
                      </span>
                      <div>
                        <div className="font-medium text-foreground">
                          {c.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {c.phone || "No phone"}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div
                        className={`text-sm font-bold tabular-nums ${
                          c.current_balance > 0
                            ? "text-amber-700"
                            : "text-emerald-700"
                        }`}
                      >
                        ₹{c.current_balance.toLocaleString("en-IN")}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Limit ₹{c.credit_limit}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Transaction Timeline */}
        <div className="card-elevated rounded-xl border border-border bg-card p-5 lg:col-span-7">
          {selected ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-bold text-foreground">
                    {selected.name}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Outstanding Balance:{" "}
                    <span className="font-semibold tabular-nums text-foreground">
                      ₹{selected.current_balance.toLocaleString("en-IN")}
                    </span>
                  </p>
                </div>
                {selected.current_balance > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => sendSmsReminder(selected)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      SMS
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSettleModal(selected);
                        setSettleAmount(String(selected.current_balance));
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white hover:bg-primary-hover"
                    >
                      <IndianRupee className="h-3.5 w-3.5" />
                      Settle Amount
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4 divide-y divide-border">
                {transactions.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No transactions recorded yet.
                  </p>
                ) : (
                  transactions.map((tx) => {
                    const [title, smsBody] = tx.note.split("::");
                    const isReminder = Boolean(smsBody);
                    const isExpanded = expandedTxId === tx.id;
                    return (
                      <div key={tx.id} className="py-3 text-sm">
                        <div
                          onClick={() => {
                            if (isReminder) {
                              setExpandedTxId(isExpanded ? null : tx.id);
                            }
                          }}
                          className={`flex items-center justify-between ${
                            isReminder ? "cursor-pointer hover:opacity-80" : ""
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${
                                tx.type === "credit_payment"
                                  ? "bg-emerald-500"
                                  : "bg-amber-500"
                              }`}
                            />
                            <div>
                              <p className="font-medium text-foreground">
                                {title}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {new Date(tx.created_at).toLocaleString(
                                  "en-IN",
                                  {
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                  }
                                )}
                              </p>
                            </div>
                          </div>
                          {!isReminder && (
                            <div
                              className={`font-semibold tabular-nums ${
                                tx.type === "credit_payment"
                                  ? "text-emerald-700"
                                  : "text-amber-700"
                              }`}
                            >
                              {tx.type === "credit_payment" ? "-" : "+"}₹
                              {tx.amount.toLocaleString("en-IN")}
                            </div>
                          )}
                        </div>
                        {isReminder && isExpanded && (
                          <div className="mt-2 ml-5.5 rounded-lg border border-border bg-muted/50 p-3 text-xs">
                            <p className="italic text-foreground">
                              &ldquo;{smsBody}&rdquo;
                            </p>
                            <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                              <span>
                                Sent to: +91{" "}
                                {selected.phone || "No phone on file"}
                              </span>
                              <span className="font-semibold text-emerald-700">
                                Delivered
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Select a customer to view their Khata timeline.
            </p>
          )}
        </div>
      </div>

      {/* Record Payment Modal */}
      {settleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSettle}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Record Payment — {settleModal.name}
              </h3>
              <button
                type="button"
                onClick={() => setSettleModal(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Amount (₹)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  required
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Payment Mode
                </label>
                <div className="mt-1 flex rounded-lg border border-border bg-muted p-0.5">
                  {(["cash", "upi"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setSettleMode(mode);
                        setSettleNote(
                          mode === "upi"
                            ? "UPI payment received"
                            : "Cash payment received"
                        );
                      }}
                      className={`h-8 flex-1 rounded-md text-xs font-semibold uppercase tracking-wide transition-colors ${
                        settleMode === mode
                          ? "bg-primary text-white"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              {settleMode === "upi" && (
                <div className="flex flex-col items-center rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                  <div className="rounded-lg border border-border bg-white p-1.5">
                    <QRCodeSVG
                      value={`upi://pay?pa=vyapaarai@upi&pn=${encodeURIComponent(
                        "VyapaarAI Kirana"
                      )}&am=${(parseFloat(settleAmount) || 0).toFixed(
                        2
                      )}&cu=INR`}
                      size={96}
                    />
                  </div>
                  <span className="mt-2 text-xs font-semibold tabular-nums text-foreground">
                    Scan to pay ₹{(parseFloat(settleAmount) || 0).toFixed(2)}
                  </span>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Note
                </label>
                <input
                  type="text"
                  value={settleNote}
                  onChange={(e) => setSettleNote(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm focus:border-primary focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettleModal(null)}
                className="h-10 rounded-xl border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

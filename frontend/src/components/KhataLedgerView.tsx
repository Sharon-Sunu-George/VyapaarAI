"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  Copy,
  IndianRupee,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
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
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [search, setSearch] = useState("");
  const [settleModal, setSettleModal] = useState<Customer | null>(null);
  const [settleAmount, setSettleAmount] = useState("");
  const [settleMode, setSettleMode] = useState<"cash" | "upi">("cash");
  const [settleNote, setSettleNote] = useState("");
  const [udhaarModal, setUdhaarModal] = useState<Customer | null>(null);
  const [udhaarAmount, setUdhaarAmount] = useState("");
  const [udhaarNote, setUdhaarNote] = useState("Manual Udhaar entry");
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState({
    name: "",
    phone: "",
    credit_limit: "5000",
  });
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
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

  async function selectCustomer(c: Customer, openMobile = false) {
    setSelected(c);
    if (openMobile) setMobileDetailOpen(true);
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
    const modeLabel = settleMode === "upi" ? "UPI" : "Cash";
    const noteText = settleNote.trim()
      ? `${modeLabel} — ${settleNote.trim()}`
      : `${modeLabel} payment received`;
    try {
      const updated = await api.settleCustomerPayment(settleModal.id, {
        amount: amt,
        note: noteText,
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
            note: noteText,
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
      setSettleNote("");
      onToast("Payment recorded");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to record payment.");
    }
  }

  async function handleRecordUdhaar(e: React.FormEvent) {
    e.preventDefault();
    if (!udhaarModal) return;
    const amt = parseFloat(udhaarAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      onToast("Enter a valid Udhaar amount.");
      return;
    }
    const noteText = udhaarNote.trim() || "Manual Udhaar entry";
    try {
      const updated = await api.recordCustomerUdhaar(udhaarModal.id, {
        amount: amt,
        note: noteText,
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
            type: "debit_order",
            amount: amt,
            note: noteText,
            created_at: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
      setUdhaarModal(null);
      setUdhaarAmount("");
      setUdhaarNote("Manual Udhaar entry");
      onToast("Udhaar entry recorded");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to record Udhaar.");
    }
  }

  async function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!newCustomer.name.trim()) {
      onToast("Enter customer name.");
      return;
    }
    try {
      const created = await api.createCustomer({
        name: newCustomer.name.trim(),
        phone: newCustomer.phone.trim(),
        credit_limit: parseFloat(newCustomer.credit_limit) || 5000,
      });
      setCustomers((prev) => [created, ...prev]);
      setShowAddCustomer(false);
      setNewCustomer({ name: "", phone: "", credit_limit: "5000" });
      selectCustomer(created, true);
      onToast(`Added ${created.name} to Khata.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to add customer.");
    }
  }

  async function handleSaveEditCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCustomer) return;
    try {
      const updated = await api.updateCustomer(editingCustomer.id, {
        name: editingCustomer.name.trim(),
        phone: editingCustomer.phone.trim(),
        credit_limit: Number(editingCustomer.credit_limit) || 0,
      });
      setCustomers((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      if (selected?.id === updated.id) setSelected(updated);
      setEditingCustomer(null);
      onToast(`Updated ${updated.name}.`);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Failed to update customer."
      );
    }
  }

  function buildReminderText(c: Customer) {
    return `Dear ${c.name}, a repayment of ₹${c.current_balance.toLocaleString(
      "en-IN"
    )} is pending at VyapaarAI Kirana. Please complete your ₹${c.current_balance.toLocaleString(
      "en-IN"
    )} repayment at your earliest convenience. Thank you!`;
  }

  function openWhatsAppReminder(c: Customer) {
    const msg = buildReminderText(c);
    const digits = (c.phone || "").replace(/\D/g, "");
    const phoneParam = digits.length === 10 ? `91${digits}` : digits;
    window.open(
      `https://wa.me/${phoneParam}?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function copyReminderText(c: Customer) {
    const msg = buildReminderText(c);
    try {
      await navigator.clipboard.writeText(msg);
      onToast(`Copied reminder for ${c.name}`);
    } catch {
      onToast("Could not copy reminder text.");
    }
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
      <PageHeader
        title="Khata / Udhaar Ledger"
        description="Customer credit balances, transaction history, and quick settlements."
        action={
          <button
            type="button"
            onClick={() => setShowAddCustomer(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary-hover"
          >
            <UserPlus className="h-4 w-4" />
            Add Customer
          </button>
        }
      />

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
        <div
          className={`card-elevated rounded-xl border border-border bg-card lg:col-span-5 ${
            mobileDetailOpen ? "hidden lg:block" : "block"
          }`}
        >
          <div className="border-b border-border p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer or phone..."
                className="h-11 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-base text-foreground focus:border-primary focus:outline-none sm:text-sm"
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
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectCustomer(c, true)}
                    className={`flex min-h-[56px] w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-muted/60 ${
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
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Transaction Timeline */}
        <div
          className={`card-elevated rounded-xl border border-border bg-card p-5 lg:col-span-7 ${
            mobileDetailOpen ? "block" : "hidden lg:block"
          }`}
        >
          {selected ? (
            <>
              <button
                type="button"
                onClick={() => setMobileDetailOpen(false)}
                className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-primary lg:hidden"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Customers
              </button>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-foreground">
                      {selected.name}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setEditingCustomer({ ...selected })}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                      title="Edit customer details"
                      aria-label={`Edit ${selected.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {selected.phone || "No phone"} · Limit ₹
                    {selected.credit_limit.toLocaleString("en-IN")} ·
                    Outstanding:{" "}
                    <span className="font-semibold tabular-nums text-foreground">
                      ₹{selected.current_balance.toLocaleString("en-IN")}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {selected.current_balance > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => openWhatsAppReminder(selected)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-primary" />
                        WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => copyReminderText(selected)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setUdhaarModal(selected);
                      setUdhaarAmount("");
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
                  >
                    <Plus className="h-3.5 w-3.5 text-warning" />
                    Add Udhaar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettleModal(selected);
                      setSettleAmount(
                        selected.current_balance > 0
                          ? String(selected.current_balance)
                          : ""
                      );
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    <IndianRupee className="h-3.5 w-3.5" />
                    Settle
                  </button>
                </div>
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
                  inputMode="decimal"
                  step="0.5"
                  min="1"
                  required
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base tabular-nums focus:border-primary focus:outline-none sm:text-sm"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {settleModal.current_balance > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setSettleAmount(String(settleModal.current_balance))
                        }
                        className="rounded-lg border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                      >
                        Full (₹{settleModal.current_balance})
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSettleAmount(
                            String(
                              Math.round((settleModal.current_balance / 2) * 100) /
                                100
                            )
                          )
                        }
                        className="rounded-lg border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                      >
                        50%
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setSettleAmount("500")}
                    className="rounded-lg border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                  >
                    ₹500
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettleAmount("1000")}
                    className="rounded-lg border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                  >
                    ₹1,000
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Payment Mode
                </label>
                <div className="mt-1 flex gap-2">
                  {(["cash", "upi"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSettleMode(m)}
                      className={`min-h-[40px] flex-1 rounded-lg border text-xs font-semibold uppercase transition-colors ${
                        settleMode === m
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      {m}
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
                      )}&am=${(parseFloat(settleAmount) || 0).toFixed(2)}&cu=INR`}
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
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={settleNote}
                  placeholder="e.g. Received at counter"
                  onChange={(e) => setSettleNote(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettleModal(null)}
                className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Manual Udhaar Modal */}
      {udhaarModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleRecordUdhaar}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Add Udhaar — {udhaarModal.name}
              </h3>
              <button
                type="button"
                onClick={() => setUdhaarModal(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Udhaar Amount (₹)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="1"
                  required
                  value={udhaarAmount}
                  onChange={(e) => setUdhaarAmount(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base tabular-nums focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Note
                </label>
                <input
                  type="text"
                  value={udhaarNote}
                  onChange={(e) => setUdhaarNote(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUdhaarModal(null)}
                className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Save Udhaar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAddCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleAddCustomer}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Add Khata Customer
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCustomer(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Customer Name
                </label>
                <input
                  required
                  value={newCustomer.name}
                  onChange={(e) =>
                    setNewCustomer({ ...newCustomer, name: e.target.value })
                  }
                  placeholder="e.g. Ramesh Sharma"
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Phone Number
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={newCustomer.phone}
                  onChange={(e) =>
                    setNewCustomer({ ...newCustomer, phone: e.target.value })
                  }
                  placeholder="10-digit mobile"
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Credit Limit (₹)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={newCustomer.credit_limit}
                  onChange={(e) =>
                    setNewCustomer({
                      ...newCustomer,
                      credit_limit: e.target.value,
                    })
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base tabular-nums focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddCustomer(false)}
                className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Add Customer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEditCustomer}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Edit Customer
              </h3>
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Customer Name
                </label>
                <input
                  required
                  value={editingCustomer.name}
                  onChange={(e) =>
                    setEditingCustomer({
                      ...editingCustomer,
                      name: e.target.value,
                    })
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Phone Number
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={editingCustomer.phone}
                  onChange={(e) =>
                    setEditingCustomer({
                      ...editingCustomer,
                      phone: e.target.value,
                    })
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Credit Limit (₹)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={editingCustomer.credit_limit}
                  onChange={(e) =>
                    setEditingCustomer({
                      ...editingCustomer,
                      credit_limit: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-base tabular-nums focus:border-primary focus:outline-none sm:text-sm"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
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
    </div>
  );
}

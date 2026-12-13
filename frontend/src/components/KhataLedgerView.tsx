"use client";

import { useEffect, useState } from "react";
import { IndianRupee, Users, X } from "lucide-react";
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
  const [settleModal, setSettleModal] = useState<Customer | null>(null);
  const [settleAmount, setSettleAmount] = useState("");
  const [settleNote, setSettleNote] = useState("Cash payment received");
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
      const updated = await api.settleCustomerPayment(settleModal.id, {
        amount: amt,
        note: settleNote,
      });
      setCustomers((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      if (selected?.id === updated.id) {
        await selectCustomer(updated);
      }
      setSettleModal(null);
      setSettleAmount("");
      onToast(`Recorded ₹${amt} payment from ${updated.name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to record payment.");
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Khata / Udhaar Ledger
        </h1>
        <p className="text-sm text-muted-foreground">
          Customer credit balances, transaction history, and quick settlements.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Customer List */}
        <div className="rounded-xl border border-border bg-card lg:col-span-5">
          <div className="border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Customers ({customers.length})
          </div>
          <div className="divide-y divide-border">
            {loading ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                Loading customers...
              </div>
            ) : customers.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                <Users className="mx-auto mb-2 h-6 w-6" />
                No customers yet.
              </div>
            ) : (
              customers.map((c) => (
                <div
                  key={c.id}
                  onClick={() => selectCustomer(c)}
                  className={`flex cursor-pointer items-center justify-between px-4 py-3 transition-colors hover:bg-muted/60 ${
                    selected?.id === c.id ? "bg-muted" : ""
                  }`}
                >
                  <div>
                    <div className="font-medium text-foreground">{c.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {c.phone || "No phone"}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div
                        className={`text-sm font-semibold tabular-nums ${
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
                    {c.current_balance > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSettleModal(c);
                          setSettleAmount(String(c.current_balance));
                        }}
                        className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                      >
                        Settle
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Transaction Timeline */}
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-7">
          {selected ? (
            <>
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    {selected.name}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Outstanding Balance: ₹
                    {selected.current_balance.toLocaleString("en-IN")}
                  </p>
                </div>
                {selected.current_balance > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettleModal(selected);
                      setSettleAmount(String(selected.current_balance));
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    <IndianRupee className="h-3.5 w-3.5" />
                    Record Payment
                  </button>
                )}
              </div>

              <div className="mt-4 divide-y divide-border">
                {transactions.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No transactions recorded yet.
                  </p>
                ) : (
                  transactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-medium text-foreground">{tx.note}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(tx.created_at).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </p>
                      </div>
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
                    </div>
                  ))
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
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-foreground">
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
                className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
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

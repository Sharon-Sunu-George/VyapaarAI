"use client";

import { useEffect, useState, type DragEvent, type FormEvent } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useOrderWorkflow } from "@/hooks/useOrderWorkflow";

interface OrderWorkflowProps {
  onConfirmed: () => void;
}

const SAMPLE_ORDERS = [
  {
    label: "Hinglish Udhaar",
    text: "Ramesh: 2kg aashirvaad atta, 1 amul milk blue, 500g sugar - udhaar pe rakhna, sham ko bhejna",
  },
  {
    label: "Kannada Mix",
    text: "Vikram avare: eradu pkt grm masala, 500ml parachute oil, onduvare kg surf excel, gpay madidini",
  },
  {
    label: "Ambiguous List",
    text: "Sunita: one pyaz, biskoot, 2 peti water bottle, 250g lal masoor",
  },
];

const KIRANA_UNITS = [
  "kg",
  "g",
  "L",
  "ml",
  "packet",
  "piece",
  "dozen",
  "bori",
  "peti",
];

export function OrderWorkflow({ onConfirmed }: OrderWorkflowProps) {
  const workflow = useOrderWorkflow(onConfirmed);
  const [captureTab, setCaptureTab] = useState<"text" | "image">("text");
  const [textInput, setTextInput] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  function submitText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void workflow.extractText(textInput);
  }

  function submitImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void workflow.extractImage(selectedFile);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setSelectedFile(file);
    }
  }

  function discardDraft() {
    workflow.setRawInput("");
    window.location.reload();
  }

  const ambiguousCount = workflow.review.items.filter(
    (item) => item.status === "ambiguous" || item.quantity === null,
  ).length;

  return (
    <section aria-labelledby="order-entry-heading" className="space-y-6">
      {/* Unified Capture Card */}
      <div className="rounded-xl border border-border bg-card p-4 md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="order-entry-heading"
              className="font-heading text-lg font-semibold text-foreground"
            >
              Capture New Order
            </h2>
            <p className="text-sm text-muted-foreground">
              Paste WhatsApp text or upload a handwritten bill for AI extraction.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Order input method"
            className="inline-flex rounded-lg border border-border bg-muted p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={captureTab === "text"}
              onClick={() => setCaptureTab("text")}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                captureTab === "text"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Paste / Type Order
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={captureTab === "image"}
              onClick={() => setCaptureTab("image")}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                captureTab === "image"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Upload Bill Photo
            </button>
          </div>
        </div>

        {captureTab === "text" ? (
          <form onSubmit={submitText} className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Try a sample:
              </span>
              {SAMPLE_ORDERS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setTextInput(sample.text);
                    void workflow.extractText(sample.text);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />
                  {sample.label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="order-text" className="sr-only">
                Order text
              </label>
              <textarea
                id="order-text"
                rows={3}
                value={textInput}
                onChange={(event) => setTextInput(event.target.value)}
                placeholder="e.g., Ramesh: 2kg aashirvaad atta, 1 amul milk blue, 500g sugar - udhaar"
                required
                className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={workflow.isExtracting}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {workflow.isExtracting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Structuring items…
                  </>
                ) : (
                  "Extract Order"
                )}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={submitImage} className="mt-4 space-y-4">
            <label
              htmlFor="order-image"
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex min-h-[140px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? "border-primary bg-muted"
                  : "border-border bg-background hover:border-primary/60"
              }`}
            >
              <input
                id="order-image"
                name="file"
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setSelectedFile(file);
                }}
              />
              {previewUrl ? (
                <div className="flex flex-col items-center gap-3 sm:flex-row">
                  <img
                    src={previewUrl}
                    alt="Selected bill preview"
                    className="h-24 w-24 rounded-lg border border-border object-cover"
                  />
                  <div className="text-left">
                    <p className="text-sm font-medium text-foreground">
                      {selectedFile?.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Click or drop another photo to replace
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <Upload
                    className="mb-2 h-7 w-7 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-foreground">
                    Drop a handwritten list or tap to take a photo
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Supports JPG, PNG, WebP
                  </p>
                </>
              )}
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={workflow.isExtracting || !selectedFile}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {workflow.isExtracting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Reading bill with OCR…
                  </>
                ) : (
                  <>
                    <ImageIcon className="h-4 w-4" aria-hidden="true" />
                    Extract from Photo
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {workflow.error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-red-50 p-3 text-sm text-destructive"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{workflow.error}</span>
          </div>
        )}
      </div>

      {/* Side-by-Side Verification Workspace */}
      {workflow.sourceType && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Pane: Sticky Source Evidence */}
          <aside className="lg:col-span-5">
            <div className="sticky top-20 rounded-xl border border-border bg-card p-4 md:p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h3 className="font-heading text-base font-semibold text-foreground">
                  Source Evidence
                </h3>
                <button
                  type="button"
                  onClick={discardDraft}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Discard Draft
                </button>
              </div>

              {workflow.sourceType === "image" && previewUrl && (
                <div className="overflow-hidden rounded-lg border border-border bg-muted">
                  <img
                    src={previewUrl}
                    alt="Uploaded bill evidence"
                    className="max-h-72 w-full object-contain"
                  />
                </div>
              )}

              <div>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {workflow.sourceType === "image"
                    ? "OCR Extracted Text"
                    : "Original Order Text"}
                </p>
                <pre className="whitespace-pre-wrap rounded-lg border border-border bg-muted p-3 font-mono text-xs leading-relaxed text-foreground">
                  {workflow.extractedText ?? workflow.rawInput}
                </pre>
              </div>
            </div>
          </aside>

          {/* Right Pane: Editable Structured Draft */}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void workflow.confirmOrder();
            }}
            className="lg:col-span-7 rounded-xl border border-border bg-card p-4 md:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h3 className="font-heading text-base font-semibold text-foreground">
                  Verify &amp; Confirm Draft
                </h3>
                <p className="text-xs text-muted-foreground">
                  Human confirmation is required before saving to the ledger.
                </p>
              </div>
              {ambiguousCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-bg px-3 py-1 text-xs font-semibold text-warning">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  {ambiguousCount} {ambiguousCount === 1 ? "item" : "items"} need
                  review
                </span>
              )}
            </div>

            {/* Customer, Payment Status & Notes */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="customer-name"
                  className="mb-1.5 block text-xs font-semibold text-foreground"
                >
                  Customer Name
                </label>
                <input
                  id="customer-name"
                  value={workflow.review.customerName}
                  onChange={(event) =>
                    workflow.updateReview("customerName", event.target.value)
                  }
                  placeholder="e.g., Ramesh"
                  required
                  className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-[16px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-foreground">
                  Payment Status
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => workflow.updateReview("paymentStatus", "paid")}
                    className={`min-h-[44px] rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      workflow.review.paymentStatus === "paid"
                        ? "border-success bg-success-bg text-success"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Paid
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      workflow.updateReview("paymentStatus", "pending")
                    }
                    className={`min-h-[44px] rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      workflow.review.paymentStatus === "pending"
                        ? "border-warning bg-warning-bg text-warning"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Udhaar (Pending)
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="order-notes"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                Delivery / Order Notes
              </label>
              <input
                id="order-notes"
                value={workflow.review.notes}
                onChange={(event) =>
                  workflow.updateReview("notes", event.target.value)
                }
                placeholder="Optional delivery instructions"
                className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-[16px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </div>

            <datalist id="kirana-units">
              {KIRANA_UNITS.map((unit) => (
                <option key={unit} value={unit} />
              ))}
            </datalist>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-muted text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2.5">
                      Product &amp; Provenance
                    </th>
                    <th scope="col" className="w-24 px-3 py-2.5">
                      Qty
                    </th>
                    <th scope="col" className="w-28 px-3 py-2.5">
                      Unit
                    </th>
                    <th scope="col" className="w-12 px-2 py-2.5 text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {workflow.review.items.map((item, index) => {
                    const needsReview =
                      item.status === "ambiguous" || item.quantity === null;
                    return (
                      <tr
                        key={`${item.raw_term}-${index}`}
                        className={
                          needsReview
                            ? "border-l-4 border-l-amber-500 bg-amber-50/60"
                            : "bg-card"
                        }
                      >
                        <td className="px-3 py-3 align-top space-y-1.5">
                          <label
                            className="sr-only"
                            htmlFor={`product-${index}`}
                          >
                            Product name for item {index + 1}
                          </label>
                          <input
                            id={`product-${index}`}
                            value={item.product_name}
                            onChange={(event) =>
                              workflow.updateItem(index, {
                                product_name: event.target.value,
                              })
                            }
                            required
                            className="min-h-[40px] w-full rounded-md border border-border bg-background px-2.5 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          />
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="text-muted-foreground">
                              Raw: &ldquo;{item.raw_term || "Manual item"}&rdquo;
                            </span>
                            {needsReview && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2 py-0.5 font-medium text-warning">
                                <AlertTriangle
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Needs Review
                              </span>
                            )}
                            {item.resolved_via_memory && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-memory-bg px-2 py-0.5 font-medium text-memory">
                                <Sparkles
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Memory
                              </span>
                            )}
                            {item.save_alias && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-memory-bg px-2 py-0.5 font-medium text-memory">
                                Learn alias: &ldquo;{item.raw_term}&rdquo; →{" "}
                                &ldquo;{item.product_name}&rdquo;
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <label
                            className="sr-only"
                            htmlFor={`quantity-${index}`}
                          >
                            Quantity for item {index + 1}
                          </label>
                          <input
                            id={`quantity-${index}`}
                            type="number"
                            step="any"
                            value={item.quantity ?? ""}
                            onChange={(event) =>
                              workflow.updateItem(index, {
                                quantity:
                                  event.target.value === ""
                                    ? null
                                    : Number(event.target.value),
                              })
                            }
                            className="min-h-[40px] w-full rounded-md border border-border bg-background px-2.5 font-mono text-sm tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          />
                        </td>
                        <td className="px-3 py-3 align-top">
                          <label className="sr-only" htmlFor={`unit-${index}`}>
                            Unit for item {index + 1}
                          </label>
                          <input
                            id={`unit-${index}`}
                            list="kirana-units"
                            value={item.unit ?? ""}
                            onChange={(event) =>
                              workflow.updateItem(index, {
                                unit: event.target.value || null,
                              })
                            }
                            className="min-h-[40px] w-full rounded-md border border-border bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          />
                        </td>
                        <td className="px-2 py-3 align-top text-right">
                          <button
                            type="button"
                            aria-label={`Delete ${item.product_name || `item ${index + 1}`}`}
                            onClick={() => workflow.deleteItem(index)}
                            className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards (< 768px) */}
            <div className="space-y-3 md:hidden">
              {workflow.review.items.map((item, index) => {
                const needsReview =
                  item.status === "ambiguous" || item.quantity === null;
                return (
                  <div
                    key={`mobile-${item.raw_term}-${index}`}
                    className={`rounded-xl border border-border p-3.5 space-y-3 ${
                      needsReview
                        ? "border-l-4 border-l-amber-500 bg-amber-50/60"
                        : "bg-background"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-medium text-muted-foreground">
                          Raw: &ldquo;{item.raw_term || "Manual item"}&rdquo;
                        </span>
                        {needsReview && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2 py-0.5 font-medium text-warning">
                            <AlertTriangle
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            Needs Review
                          </span>
                        )}
                        {item.resolved_via_memory && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-memory-bg px-2 py-0.5 font-medium text-memory">
                            Memory
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete ${item.product_name || `item ${index + 1}`}`}
                        onClick={() => workflow.deleteItem(index)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted-foreground hover:bg-red-50 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div>
                      <label
                        htmlFor={`mobile-product-${index}`}
                        className="mb-1 block text-xs font-medium text-muted-foreground"
                      >
                        Product Name
                      </label>
                      <input
                        id={`mobile-product-${index}`}
                        value={item.product_name}
                        onChange={(event) =>
                          workflow.updateItem(index, {
                            product_name: event.target.value,
                          })
                        }
                        required
                        className="min-h-[44px] w-full rounded-lg border border-border bg-card px-3 text-[16px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`mobile-qty-${index}`}
                          className="mb-1 block text-xs font-medium text-muted-foreground"
                        >
                          Quantity
                        </label>
                        <input
                          id={`mobile-qty-${index}`}
                          type="number"
                          step="any"
                          value={item.quantity ?? ""}
                          onChange={(event) =>
                            workflow.updateItem(index, {
                              quantity:
                                event.target.value === ""
                                  ? null
                                  : Number(event.target.value),
                            })
                          }
                          className="min-h-[44px] w-full rounded-lg border border-border bg-card px-3 font-mono text-[16px] tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`mobile-unit-${index}`}
                          className="mb-1 block text-xs font-medium text-muted-foreground"
                        >
                          Unit
                        </label>
                        <input
                          id={`mobile-unit-${index}`}
                          list="kirana-units"
                          value={item.unit ?? ""}
                          onChange={(event) =>
                            workflow.updateItem(index, {
                              unit: event.target.value || null,
                            })
                          }
                          className="min-h-[44px] w-full rounded-lg border border-border bg-card px-3 text-[16px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        />
                      </div>
                    </div>

                    {item.save_alias && (
                      <p className="rounded-md bg-memory-bg px-2.5 py-1.5 text-xs font-medium text-memory">
                        Learn alias: &ldquo;{item.raw_term}&rdquo; → &ldquo;
                        {item.product_name}&rdquo;
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Pinned Action Footer */}
            <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={workflow.addItem}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Item
              </button>

              <button
                type="submit"
                disabled={workflow.isConfirming}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-success px-6 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-success focus-visible:ring-offset-2"
              >
                {workflow.isConfirming ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Saving Order…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Confirm &amp; Save Order
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

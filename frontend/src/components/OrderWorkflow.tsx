"use client";

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  FileText,
  Languages,
  Loader2,
  PencilLine,
  Plus,
  ScanText,
  Trash2,
  X,
} from "lucide-react";
import { ActivityStrip } from "@/components/ActivityStrip";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PageHeader } from "@/components/PageHeader";
import { useOrderWorkflow } from "@/hooks/useOrderWorkflow";
import { cn } from "@/lib/format";
import type {
  EditableReviewItem,
  LedgerFilter,
  OrderSourceType,
  WorkspaceTab,
} from "@/types/vyapaar";

interface OrderWorkflowProps {
  refreshKey: number;
  onNavigate: (tab: WorkspaceTab, filter?: LedgerFilter) => void;
  onConfirmed: () => void;
}

const SAMPLE_ORDERS = [
  {
    label: "Hinglish Udhaar",
    icon: FileText,
    text: "Ramesh: 2kg aashirvaad atta, 1 amul milk blue, 500g sugar - udhaar pe rakhna, sham ko bhejna",
  },
  {
    label: "Kannada Mix",
    icon: Languages,
    text: "Vikram avare: eradu pkt grm masala, 500ml parachute oil, onduvare kg surf excel, gpay madidini",
  },
  {
    label: "Ambiguous List",
    icon: AlertTriangle,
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

type ItemPatch = Partial<
  Pick<EditableReviewItem, "product_name" | "quantity" | "unit">
>;

export function OrderWorkflow({
  refreshKey,
  onNavigate,
  onConfirmed,
}: OrderWorkflowProps) {
  const [captureMode, setCaptureMode] = useState<"text" | "image">("text");
  const [textInput, setTextInput] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const workflow = useOrderWorkflow(() => {
    setTextInput("");
    setSelectedFile(null);
    setFileError(null);
    onConfirmed();
  });

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const isReviewing = Boolean(workflow.sourceType);
  const currentError = workflow.error ?? fileError;

  function submitText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void workflow.extractText(textInput);
  }

  function submitImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void workflow.extractImage(selectedFile);
  }

  function applySample(text: string) {
    setTextInput(text);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(text.length, text.length);
    });
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFileError("Please choose an image file of the bill.");
      return;
    }
    setFileError(null);
    setSelectedFile(file);
  }

  function discardDraft() {
    setConfirmDiscardOpen(false);
    workflow.discard();
    setTextInput("");
    setSelectedFile(null);
    setFileError(null);
  }

  return (
    <section aria-labelledby="new-order-title" className="space-y-5">
      {isReviewing ? (
        <PageHeader
          id="new-order-title"
          title="Review Order"
          description="Check what VyapaarAI read against the original order, then confirm to save it."
          action={
            <button
              type="button"
              onClick={() => setConfirmDiscardOpen(true)}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Discard draft
            </button>
          }
        />
      ) : (
        <PageHeader
          id="new-order-title"
          title="New Order"
          description="Enter a customer order or upload a handwritten bill."
        />
      )}

      {!isReviewing ? (
        <>
          <ActivityStrip refreshKey={refreshKey} onNavigate={onNavigate} />

          <div className="rounded-xl border border-border bg-card">
            <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-primary">
                  <ClipboardList className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Take a new order
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Paste a WhatsApp message or use a bill photo.
                  </p>
                </div>
              </div>

              <div
                role="group"
                aria-label="Order input method"
                className="inline-flex w-full rounded-lg border border-border bg-muted/70 p-1 sm:w-auto"
              >
                <button
                  type="button"
                  aria-pressed={captureMode === "text"}
                  onClick={() => setCaptureMode("text")}
                  className={cn(
                    "inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-10 sm:flex-none",
                    captureMode === "text"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Paste / Type Order
                </button>
                <button
                  type="button"
                  aria-pressed={captureMode === "image"}
                  onClick={() => setCaptureMode("image")}
                  className={cn(
                    "inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-10 sm:flex-none",
                    captureMode === "image"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload Bill Photo
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5">
              {captureMode === "text" ? (
                <form
                  onSubmit={submitText}
                  className="space-y-4"
                  aria-busy={workflow.isExtracting}
                >
                  <div>
                    <label
                      htmlFor="order-text"
                      className="mb-1.5 block text-[13px] font-medium text-foreground"
                    >
                      Order message
                    </label>
                    <textarea
                      ref={textareaRef}
                      id="order-text"
                      rows={4}
                      value={textInput}
                      onChange={(event) => setTextInput(event.target.value)}
                      placeholder="e.g., Ramesh 2kg aashirvaad atta, 1 amul milk blue, 500g sugar - udhaar"
                      required
                      className="min-h-[136px] w-full rounded-lg border border-border bg-background/40 px-3.5 py-3 text-[16px] leading-relaxed text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/15"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Try an example
                    </span>
                    {SAMPLE_ORDERS.map((sample) => {
                      const SampleIcon = sample.icon;
                      return (
                        <button
                          key={sample.label}
                          type="button"
                          onClick={() => applySample(sample.text)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-[32px]"
                        >
                          <SampleIcon
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          {sample.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Supports English, Hinglish and Kannada transliterations.
                    </p>
                    <button
                      type="submit"
                      disabled={workflow.isExtracting}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      {workflow.isExtracting ? (
                        <>
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                          Reading order…
                        </>
                      ) : (
                        <>
                          Extract Order
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={submitImage}
                  className="space-y-4"
                  aria-busy={workflow.isExtracting}
                >
                  <label
                    htmlFor="order-image"
                    onDragOver={(event) => {
                      event.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={cn(
                      "flex min-h-[132px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-5 text-center transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15",
                      isDragging
                        ? "border-primary bg-primary/5"
                        : "border-border bg-background/40 hover:border-primary/40 hover:bg-muted/50",
                    )}
                  >
                    <input
                      id="order-image"
                      name="file"
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(event) => {
                        setFileError(null);
                        setSelectedFile(event.target.files?.[0] ?? null);
                      }}
                    />
                    {previewUrl ? (
                      <div className="flex w-full items-center gap-3 text-left">
                        <img
                          src={previewUrl}
                          alt="Selected bill preview"
                          className="h-16 w-16 shrink-0 rounded-lg border border-border object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {selectedFile?.name}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Tap to choose a different photo
                          </p>
                        </div>
                      </div>
                    ) : (
                      <>
                        <span className="mb-2 grid h-10 w-10 place-items-center rounded-lg border border-border bg-card text-muted-foreground">
                          <Camera className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <p className="text-sm font-medium text-foreground">
                          Take or choose a bill photo
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          JPG, PNG or WebP
                        </p>
                      </>
                    )}
                  </label>

                  <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      You can correct anything before saving.
                    </p>
                    <button
                      type="submit"
                      disabled={workflow.isExtracting || !selectedFile}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      {workflow.isExtracting ? (
                        <>
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                          Reading bill…
                        </>
                      ) : (
                        <>
                          <ScanText className="h-4 w-4" aria-hidden="true" />
                          Extract from Photo
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {currentError ? (
                <ErrorNote message={currentError} className="mt-4" />
              ) : null}
            </div>
          </div>
        </>
      ) : (
        <ReviewWorkspace
          workflow={workflow}
          previewUrl={previewUrl}
          imageName={selectedFile?.name ?? null}
        />
      )}

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Discard this draft?"
        description="The extracted items and your corrections will be cleared without saving to the ledger."
        confirmLabel="Discard draft"
        onConfirm={discardDraft}
        onCancel={() => setConfirmDiscardOpen(false)}
      />
    </section>
  );
}

interface ReviewWorkspaceProps {
  workflow: ReturnType<typeof useOrderWorkflow>;
  previewUrl: string | null;
  imageName: string | null;
}

function ReviewWorkspace({
  workflow,
  previewUrl,
  imageName,
}: ReviewWorkspaceProps) {
  const sourceType = workflow.sourceType as OrderSourceType;
  const sourceLabel =
    sourceType === "image" ? "Bill photo" : "WhatsApp text";
  const ambiguousCount = workflow.review.items.filter(
    (item) => item.status === "ambiguous" || item.quantity === null,
  ).length;
  const itemCount = workflow.review.items.length;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void workflow.confirmOrder();
  }

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <aside className="hidden lg:sticky lg:top-20 lg:block lg:self-start">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <SourceHeader sourceType={sourceType} sourceLabel={sourceLabel} />
            <div className="p-4">
              <SourceContent
                sourceType={sourceType}
                rawInput={workflow.rawInput}
                extractedText={workflow.extractedText}
                previewUrl={previewUrl}
                imageName={imageName}
              />
            </div>
          </div>
        </aside>

        <div className="min-w-0 space-y-4">
          <details
            open
            className="group overflow-hidden rounded-xl border border-border bg-card lg:hidden"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                {sourceType === "image" ? (
                  <Camera className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <FileText className="h-4 w-4" aria-hidden="true" />
                )}
                Original order
              </span>
              <span className="inline-flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
                {sourceLabel}
                <ChevronDown
                  className="h-4 w-4 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </span>
            </summary>
            <div className="border-t border-border p-4">
              <SourceContent
                sourceType={sourceType}
                rawInput={workflow.rawInput}
                extractedText={workflow.extractedText}
                previewUrl={previewUrl}
                imageName={imageName}
              />
            </div>
          </details>

          <form
            id="review-order-form"
            onSubmit={submit}
            className="overflow-hidden rounded-xl border border-border bg-card"
          >
            <div className="space-y-4 p-4 sm:p-5">
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_15rem]">
                <div>
                  <label
                    htmlFor="customer-name"
                    className="mb-1.5 block text-[13px] font-medium text-foreground"
                  >
                    Customer name
                  </label>
                  <input
                    id="customer-name"
                    value={workflow.review.customerName}
                    onChange={(event) =>
                      workflow.updateReview("customerName", event.target.value)
                    }
                    placeholder="e.g., Ramesh"
                    required
                    autoComplete="off"
                    className="h-11 w-full rounded-lg border border-border bg-background/40 px-3 text-[16px] text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />
                </div>

                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-foreground">
                    Payment
                  </span>
                  <div
                    role="group"
                    aria-label="Payment status"
                    className="grid grid-cols-2 gap-2"
                  >
                    <button
                      type="button"
                      aria-pressed={workflow.review.paymentStatus === "paid"}
                      onClick={() =>
                        workflow.updateReview("paymentStatus", "paid")
                      }
                      className={cn(
                        "inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        workflow.review.paymentStatus === "paid"
                          ? "border-success/40 bg-success-bg text-success"
                          : "border-border bg-card text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Paid
                    </button>
                    <button
                      type="button"
                      aria-pressed={
                        workflow.review.paymentStatus === "pending"
                      }
                      onClick={() =>
                        workflow.updateReview("paymentStatus", "pending")
                      }
                      className={cn(
                        "inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        workflow.review.paymentStatus === "pending"
                          ? "border-warning/40 bg-warning-bg text-warning"
                          : "border-border bg-card text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Clock className="h-4 w-4" aria-hidden="true" />
                      Udhaar
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="order-notes"
                  className="mb-1.5 block text-[13px] font-medium text-foreground"
                >
                  Delivery / order notes{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </label>
                <input
                  id="order-notes"
                  value={workflow.review.notes}
                  onChange={(event) =>
                    workflow.updateReview("notes", event.target.value)
                  }
                  placeholder="e.g., Deliver in the evening"
                  className="h-11 w-full rounded-lg border border-border bg-background/40 px-3 text-[16px] text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
              </div>
            </div>

            <datalist id="kirana-units">
              {KIRANA_UNITS.map((unit) => (
                <option key={unit} value={unit} />
              ))}
            </datalist>

            <div className="border-t border-border">
              <div className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Items{" "}
                    <span className="ml-0.5 font-normal tabular-nums text-muted-foreground">
                      {itemCount}
                    </span>
                  </h2>
                  {ambiguousCount > 0 ? (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-warning">
                      <AlertTriangle
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      {ambiguousCount === 1
                        ? "1 item needs a check"
                        : `${ambiguousCount} items need a check`}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Edit names, quantities and units.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={workflow.addItem}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-10"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add item
                </button>
              </div>

              {itemCount === 0 ? (
                <div className="border-t border-border px-4 py-8 text-center">
                  <p className="text-sm font-medium text-foreground">
                    No items yet.
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Add the first product in this order.
                  </p>
                </div>
              ) : (
                <ul className="border-t border-border">
                  {workflow.review.items.map((item, index) => (
                    <ItemRow
                      key={`${item.raw_term}-${index}`}
                      item={item}
                      index={index}
                      onChange={(patch) => workflow.updateItem(index, patch)}
                      onDelete={() => workflow.deleteItem(index)}
                    />
                  ))}
                </ul>
              )}
            </div>

            {workflow.error ? (
              <div className="hidden px-4 pt-3 sm:px-5 lg:block">
                <ErrorNote message={workflow.error} />
              </div>
            ) : null}

            <div className="hidden items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-4 sm:px-5 lg:flex">
              <p className="text-xs text-muted-foreground">
                Nothing is saved until you confirm.
              </p>
              <ConfirmButton isConfirming={workflow.isConfirming} />
            </div>
          </form>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-border bg-card/95 px-4 py-3 backdrop-blur lg:hidden">
        {workflow.error ? (
          <p
            role="alert"
            className="mb-2 flex items-start gap-1.5 text-xs font-medium text-destructive"
          >
            <AlertTriangle
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            {workflow.error}
          </p>
        ) : null}
        <button
          type="submit"
          form="review-order-form"
          disabled={workflow.isConfirming}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {workflow.isConfirming ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Saving…
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Confirm &amp; Save Order
            </>
          )}
        </button>
      </div>
    </div>
  );
}

interface SourceHeaderProps {
  sourceType: OrderSourceType;
  sourceLabel: string;
}

function SourceHeader({ sourceType, sourceLabel }: SourceHeaderProps) {
  const Icon = sourceType === "image" ? Camera : FileText;
  return (
    <div className="flex items-center gap-2 border-b border-border px-4 py-3">
      <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      <h2 className="text-sm font-semibold text-foreground">Original order</h2>
      <span className="ml-auto rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        {sourceLabel}
      </span>
    </div>
  );
}

interface SourceContentProps {
  sourceType: OrderSourceType;
  rawInput: string;
  extractedText: string | null;
  previewUrl: string | null;
  imageName: string | null;
}

function SourceContent({
  sourceType,
  rawInput,
  extractedText,
  previewUrl,
  imageName,
}: SourceContentProps) {
  return (
    <div className="space-y-4">
      {sourceType === "image" && previewUrl ? (
        <div>
          <div className="overflow-hidden rounded-lg border border-border bg-muted">
            <img
              src={previewUrl}
              alt={imageName ? `Bill photo: ${imageName}` : "Uploaded bill photo"}
              className="max-h-80 w-full object-contain"
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate">{imageName ?? "Uploaded bill"}</span>
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Open full size
            </a>
          </div>
        </div>
      ) : null}

      {sourceType === "image" ? (
        <details className="group rounded-lg border border-border bg-background/60">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-xs font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-1.5">
              <ScanText className="h-3.5 w-3.5" aria-hidden="true" />
              Text read from bill
            </span>
            <ChevronDown
              className="h-4 w-4 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap border-t border-border px-3 py-2.5 font-sans text-xs leading-relaxed text-foreground">{extractedText ?? rawInput}</pre>
        </details>
      ) : (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Customer message
          </p>
          <blockquote className="mt-2 border-l-2 border-primary/30 pl-3 text-sm leading-relaxed text-foreground">
            <p className="whitespace-pre-wrap">{rawInput}</p>
          </blockquote>
        </div>
      )}
    </div>
  );
}

interface ItemRowProps {
  item: EditableReviewItem;
  index: number;
  onChange: (patch: ItemPatch) => void;
  onDelete: () => void;
}

function ItemRow({ item, index, onChange, onDelete }: ItemRowProps) {
  const needsReview = item.status === "ambiguous" || item.quantity === null;
  const productId = `product-${index}`;
  const quantityId = `quantity-${index}`;
  const unitId = `unit-${index}`;

  return (
    <li
      className={cn(
        "relative border-b border-border last:border-b-0",
        needsReview && "bg-warning-bg/40",
      )}
    >
      {needsReview ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-[3px] bg-warning/70"
        />
      ) : null}

      <div className="relative grid grid-cols-2 gap-x-3 gap-y-3 p-3 sm:grid-cols-[minmax(0,1fr)_5rem_5rem_2.75rem] sm:items-start">
        <div className="col-span-2 min-w-0 sm:col-span-1">
          <label
            htmlFor={productId}
            className="mb-1 block text-[11px] font-medium text-muted-foreground sm:sr-only"
          >
            Product
          </label>
          <input
            id={productId}
            value={item.product_name}
            onChange={(event) =>
              onChange({ product_name: event.target.value })
            }
            required
            placeholder="Product name"
            className="h-11 w-full rounded-lg border border-border bg-card px-3 pr-12 text-[16px] font-medium text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:pr-3"
          />

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] leading-snug">
            {item.raw_term ? (
              <span className="text-muted-foreground">
                Written as “{item.raw_term}”
              </span>
            ) : (
              <span className="text-muted-foreground">Added by you</span>
            )}
            {needsReview ? (
              <span className="inline-flex items-center gap-1 font-medium text-warning">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                Check this item
              </span>
            ) : null}
            {item.resolved_via_memory ? (
              <span
                className="inline-flex items-center gap-1 font-medium text-primary"
                title={item.memory_note ?? undefined}
              >
                <BookMarked className="h-3 w-3" aria-hidden="true" />
                Matched from saved nickname
              </span>
            ) : null}
            {item.save_alias ? (
              <span className="inline-flex items-center gap-1 font-medium text-primary">
                <PencilLine className="h-3 w-3" aria-hidden="true" />
                Will remember “{item.raw_term}”
              </span>
            ) : null}
          </div>
        </div>

        <div>
          <label
            htmlFor={quantityId}
            className="mb-1 block text-[11px] font-medium text-muted-foreground sm:sr-only"
          >
            Qty
          </label>
          <input
            id={quantityId}
            type="number"
            inputMode="decimal"
            step="any"
            value={item.quantity ?? ""}
            onChange={(event) =>
              onChange({
                quantity:
                  event.target.value === ""
                    ? null
                    : Number(event.target.value),
              })
            }
            placeholder="0"
            className="h-11 w-full rounded-lg border border-border bg-card px-2.5 text-[16px] tabular-nums text-foreground placeholder:text-muted-foreground/60 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
        </div>

        <div>
          <label
            htmlFor={unitId}
            className="mb-1 block text-[11px] font-medium text-muted-foreground sm:sr-only"
          >
            Unit
          </label>
          <input
            id={unitId}
            list="kirana-units"
            value={item.unit ?? ""}
            onChange={(event) => onChange({ unit: event.target.value || null })}
            placeholder="kg"
            className="h-11 w-full rounded-lg border border-border bg-card px-2.5 text-[16px] text-foreground placeholder:text-muted-foreground/60 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
        </div>

        <div className="absolute right-3 top-3 sm:static sm:flex sm:justify-center">
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Remove ${
              item.product_name || `item ${index + 1}`
            }`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
          >
            <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}

function ConfirmButton({ isConfirming }: { isConfirming: boolean }) {
  return (
    <button
      type="submit"
      disabled={isConfirming}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      {isConfirming ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Saving…
        </>
      ) : (
        <>
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Confirm &amp; Save Order
        </>
      )}
    </button>
  );
}

function ErrorNote({
  message,
  className,
}: {
  message: string;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive",
        className,
      )}
    >
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0"
        aria-hidden="true"
      />
      <span>{message}</span>
    </div>
  );
}

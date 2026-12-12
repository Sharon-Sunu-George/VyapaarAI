"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import type {
  EditableReviewItem,
  ExtractionResult,
  OrderSourceType,
  PaymentStatus,
} from "@/types/vyapaar";

interface ReviewState {
  customerName: string;
  paymentStatus: PaymentStatus;
  notes: string;
  items: EditableReviewItem[];
}

const emptyReview: ReviewState = {
  customerName: "",
  paymentStatus: "pending",
  notes: "",
  items: [],
};

function toReviewState(extraction: ExtractionResult): ReviewState {
  return {
    customerName: extraction.customer_name ?? "",
    paymentStatus:
      extraction.payment_status === "paid" ? "paid" : "pending",
    notes: extraction.notes ?? "",
    items: extraction.items.map((item) => ({
      ...item,
      save_alias: false,
    })),
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

export function useOrderWorkflow(onConfirmed: () => void) {
  const [rawInput, setRawInput] = useState("");
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [sourceType, setSourceType] = useState<OrderSourceType | null>(null);
  const [review, setReview] = useState<ReviewState>(emptyReview);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function extractText(text: string) {
    if (!text.trim()) {
      setError("Enter order text before extracting.");
      return;
    }

    setError(null);
    setIsExtracting(true);
    try {
      const extraction = await api.extractOrder(text);
      setRawInput(text);
      setExtractedText(null);
      setSourceType("text");
      setReview(toReviewState(extraction));
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setIsExtracting(false);
    }
  }

  async function extractImage(file: File | null) {
    if (!file) {
      setError("Choose an image before extracting.");
      return;
    }

    setError(null);
    setIsExtracting(true);
    try {
      const result = await api.extractOrderImage(file);
      setRawInput(result.extracted_text);
      setExtractedText(result.extracted_text);
      setSourceType("image");
      setReview(toReviewState(result.extraction));
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setIsExtracting(false);
    }
  }

  function updateReview<K extends "customerName" | "paymentStatus" | "notes">(
    field: K,
    value: ReviewState[K],
  ) {
    setReview((current) => ({ ...current, [field]: value }));
  }

  function updateItem(
    index: number,
    patch: Partial<
      Pick<EditableReviewItem, "product_name" | "quantity" | "unit">
    >,
  ) {
    setReview((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        if (patch.product_name !== undefined) {
          return {
            ...item,
            ...patch,
            save_alias:
              item.raw_term !== "" &&
              patch.product_name.trim() !== item.raw_term.trim(),
          };
        }
        return { ...item, ...patch };
      }),
    }));
  }

  function addItem() {
    setReview((current) => ({
      ...current,
      items: [
        ...current.items,
        {
          raw_term: "",
          product_name: "",
          quantity: null,
          unit: null,
          status: "clear",
          resolved_via_memory: false,
          memory_note: null,
          save_alias: false,
        },
      ],
    }));
  }

  function deleteItem(index: number) {
    setReview((current) => ({
      ...current,
      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  function discard() {
    setRawInput("");
    setExtractedText(null);
    setSourceType(null);
    setReview(emptyReview);
    setError(null);
  }

  async function confirmOrder() {
    if (!sourceType || !rawInput.trim()) {
      setError("Extract an order before confirming it.");
      return;
    }
    if (!review.customerName.trim()) {
      setError("Enter a customer name before confirming the order.");
      return;
    }
    if (
      review.items.length === 0 ||
      review.items.some((item) => !item.product_name.trim())
    ) {
      setError("Add at least one item and give each item a product name.");
      return;
    }

    setError(null);
    setIsConfirming(true);
    try {
      await api.confirmOrder({
        customer_name: review.customerName.trim(),
        raw_input: rawInput,
        source_type: sourceType,
        payment_status: review.paymentStatus,
        notes: review.notes.trim() || null,
        items: review.items.map((item) => ({
          raw_term: item.raw_term || null,
          product_name: item.product_name.trim(),
          quantity: item.quantity,
          unit: item.unit?.trim() || null,
          save_alias: item.save_alias,
        })),
      });
      setRawInput("");
      setExtractedText(null);
      setSourceType(null);
      setReview(emptyReview);
      onConfirmed();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setIsConfirming(false);
    }
  }

  return {
    rawInput,
    extractedText,
    sourceType,
    review,
    isExtracting,
    isConfirming,
    error,
    setRawInput,
    extractText,
    extractImage,
    updateReview,
    updateItem,
    addItem,
    deleteItem,
    discard,
    confirmOrder,
  };
}

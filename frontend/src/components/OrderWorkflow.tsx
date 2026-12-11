"use client";

import { useState, type FormEvent } from "react";
import { useOrderWorkflow } from "@/hooks/useOrderWorkflow";

interface OrderWorkflowProps {
  onConfirmed: () => void;
}

export function OrderWorkflow({ onConfirmed }: OrderWorkflowProps) {
  const workflow = useOrderWorkflow(onConfirmed);
  const [textInput, setTextInput] = useState("");

  function submitText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void workflow.extractText(textInput);
  }

  function submitImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("file");
    void workflow.extractImage(file instanceof File ? file : null);
  }

  return (
    <section aria-labelledby="order-entry-heading">
      <h2 id="order-entry-heading">New order</h2>
      <form onSubmit={submitText}>
        <label htmlFor="order-text">Order text</label>
        <textarea
          id="order-text"
          value={textInput}
          onChange={(event) => setTextInput(event.target.value)}
          required
        />
        <button type="submit" disabled={workflow.isExtracting}>
          {workflow.isExtracting ? "Extracting…" : "Extract text"}
        </button>
      </form>

      <form onSubmit={submitImage}>
        <label htmlFor="order-image">Order image</label>
        <input id="order-image" name="file" type="file" accept="image/*" />
        <button type="submit" disabled={workflow.isExtracting}>
          {workflow.isExtracting ? "Extracting…" : "Extract image"}
        </button>
      </form>

      {workflow.error && <p role="alert">{workflow.error}</p>}

      {workflow.extractedText !== null && (
        <section aria-labelledby="ocr-text-heading">
          <h3 id="ocr-text-heading">Text read from image</h3>
          <pre>{workflow.extractedText}</pre>
        </section>
      )}

      {workflow.sourceType && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void workflow.confirmOrder();
          }}
        >
          <h3>Review order</h3>
          <label htmlFor="customer-name">Customer name</label>
          <input
            id="customer-name"
            value={workflow.review.customerName}
            onChange={(event) =>
              workflow.updateReview("customerName", event.target.value)
            }
            required
          />

          <label htmlFor="payment-status">Payment status</label>
          <select
            id="payment-status"
            value={workflow.review.paymentStatus}
            onChange={(event) =>
              workflow.updateReview(
                "paymentStatus",
                event.target.value === "paid" ? "paid" : "pending",
              )
            }
          >
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
          </select>

          <label htmlFor="order-notes">Notes</label>
          <textarea
            id="order-notes"
            value={workflow.review.notes}
            onChange={(event) =>
              workflow.updateReview("notes", event.target.value)
            }
          />

          <table>
            <thead>
              <tr>
                <th scope="col">Original term</th>
                <th scope="col">Product</th>
                <th scope="col">Quantity</th>
                <th scope="col">Unit</th>
                <th scope="col">Status</th>
                <th scope="col">Memory</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {workflow.review.items.map((item, index) => (
                <tr key={`${item.raw_term}-${index}`}>
                  <td>{item.raw_term || "New item"}</td>
                  <td>
                    <label className="sr-only" htmlFor={`product-${index}`}>
                      Product name for item {index + 1}
                    </label>
                    <input
                      id={`product-${index}`}
                      value={item.product_name}
                      onChange={(event) =>
                        workflow.updateItem(
                          index,
                          { product_name: event.target.value },
                        )
                      }
                      required
                    />
                    {item.save_alias && (
                      <span> Alias will be saved</span>
                    )}
                  </td>
                  <td>
                    <label className="sr-only" htmlFor={`quantity-${index}`}>
                      Quantity for item {index + 1}
                    </label>
                    <input
                      id={`quantity-${index}`}
                      type="number"
                      step="any"
                      value={item.quantity ?? ""}
                      onChange={(event) =>
                        workflow.updateItem(
                          index,
                          {
                            quantity:
                              event.target.value === "" ||
                              !Number.isFinite(Number(event.target.value))
                                ? null
                                : Number(event.target.value),
                          },
                        )
                      }
                    />
                  </td>
                  <td>
                    <label className="sr-only" htmlFor={`unit-${index}`}>
                      Unit for item {index + 1}
                    </label>
                    <input
                      id={`unit-${index}`}
                      value={item.unit ?? ""}
                      onChange={(event) =>
                        workflow.updateItem(
                          index,
                          { unit: event.target.value || null },
                        )
                      }
                    />
                  </td>
                  <td>{item.status}</td>
                  <td>
                    {item.resolved_via_memory
                      ? item.memory_note || "Resolved via memory"
                      : item.memory_note}
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => workflow.deleteItem(index)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <button type="button" onClick={workflow.addItem}>
            Add item
          </button>
          <button type="submit" disabled={workflow.isConfirming}>
            {workflow.isConfirming ? "Saving…" : "Confirm order"}
          </button>
        </form>
      )}
    </section>
  );
}

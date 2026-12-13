import type {
  ConfirmOrderRequest,
  ConfirmOrderResponse,
  Customer,
  DashboardInsights,
  ExtractOrderResponse,
  InventoryItem,
  LedgerTransaction,
  MerchantAlias,
  Order,
  OrderStatus,
  SeedResponse,
} from "@/types/vyapaar";

/**
 * In development the FastAPI backend runs on :8000, so the browser needs an
 * absolute URL. In production the root vercel.json rewrites /api/* to the
 * backend service, so requests must stay same-origin (relative paths).
 */
const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "")
).replace(/\/+$/, "");

async function parseErrorDetail(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: unknown };
    if (typeof data.detail === "string" && data.detail.trim()) {
      return data.detail;
    }
    if (Array.isArray(data.detail)) {
      const messages = data.detail
        .map((entry) =>
          typeof entry === "object" && entry !== null && "msg" in entry
            ? String((entry as { msg: unknown }).msg)
            : "",
        )
        .filter(Boolean);
      if (messages.length > 0) {
        return messages.join("; ");
      }
    }
  } catch {
    // Fall back to HTTP status text if the response body is not JSON.
  }
  return `Request failed (${response.status} ${response.statusText || "Error"})`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  return (await response.json()) as T;
}

export interface ExtractOrderInput {
  rawText?: string;
  file?: File | null;
  customerId?: number | null;
}

export interface InventoryItemCreateInput {
  sku: string;
  canonical_name: string;
  category?: string;
  unit?: string;
  unit_price: number;
  stock_qty: number;
  low_stock_threshold?: number;
}

export interface InventoryItemPatch {
  stock_qty?: number;
  unit_price?: number;
}

export interface SettlePaymentInput {
  amount: number;
  note?: string;
}

/** POST /api/orders/extract — multipart form (raw_text and/or an image file). */
export async function extractOrder(
  input: ExtractOrderInput,
): Promise<ExtractOrderResponse> {
  const form = new FormData();
  if (input.rawText) {
    form.append("raw_text", input.rawText);
  }
  if (input.customerId !== null && input.customerId !== undefined) {
    form.append("customer_id", String(input.customerId));
  }
  if (input.file) {
    form.append("file", input.file);
    form.append("source_type", "image_parchi");
  } else {
    form.append("source_type", "text_paste");
  }
  return requestJson<ExtractOrderResponse>("/api/orders/extract", {
    method: "POST",
    body: form,
  });
}

/** POST /api/orders/{id}/confirm */
export async function confirmOrder(
  orderId: number,
  payload: ConfirmOrderRequest,
): Promise<ConfirmOrderResponse> {
  return requestJson<ConfirmOrderResponse>(`/api/orders/${orderId}/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** GET /api/orders?status=... */
export async function listOrders(
  status: OrderStatus | "all" = "all",
): Promise<Order[]> {
  const query =
    status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
  return requestJson<Order[]>(`/api/orders${query}`);
}

/** GET /api/insights/dashboard */
export async function getDashboardInsights(): Promise<DashboardInsights> {
  return requestJson<DashboardInsights>("/api/insights/dashboard");
}

/** POST /api/seed */
export async function seedDatabase(): Promise<SeedResponse> {
  return requestJson<SeedResponse>("/api/seed", { method: "POST" });
}

/** GET /api/inventory?search=... */
export async function listInventory(
  search?: string,
): Promise<InventoryItem[]> {
  const query =
    search && search.trim()
      ? `?search=${encodeURIComponent(search.trim())}`
      : "";
  return requestJson<InventoryItem[]>(`/api/inventory${query}`);
}

/** POST /api/inventory */
export async function createInventoryItem(
  input: InventoryItemCreateInput,
): Promise<InventoryItem> {
  return requestJson<InventoryItem>("/api/inventory", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

/** PATCH /api/inventory/{id} */
export async function updateInventoryItem(
  id: number,
  patch: InventoryItemPatch,
): Promise<InventoryItem> {
  return requestJson<InventoryItem>(`/api/inventory/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

/** GET /api/aliases */
export async function listAliases(): Promise<MerchantAlias[]> {
  return requestJson<MerchantAlias[]>("/api/aliases");
}

/** DELETE /api/aliases/{id} */
export async function deleteAlias(id: number): Promise<void> {
  await requestJson<{ deleted: boolean; id: number }>(`/api/aliases/${id}`, {
    method: "DELETE",
  });
}

/** GET /api/customers */
export async function listCustomers(): Promise<Customer[]> {
  return requestJson<Customer[]>("/api/customers");
}

/** GET /api/customers/{id}/transactions */
export async function getCustomerTransactions(
  customerId: number,
): Promise<LedgerTransaction[]> {
  return requestJson<LedgerTransaction[]>(
    `/api/customers/${customerId}/transactions`,
  );
}

/** POST /api/customers/{id}/settle */
export async function settleCustomerPayment(
  customerId: number,
  input: SettlePaymentInput,
): Promise<Customer> {
  return requestJson<Customer>(`/api/customers/${customerId}/settle`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: input.amount,
      note: input.note ?? "Udhaar payment received",
    }),
  });
}

/** POST /api/customers */
export async function createCustomer(input: {
  name: string;
  phone: string;
  credit_limit?: number;
}): Promise<Customer> {
  return requestJson<Customer>("/api/customers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export const api = {
  extractOrder,
  confirmOrder,
  listOrders,
  getDashboardInsights,
  seedDatabase,
  listInventory,
  createInventoryItem,
  updateInventoryItem,
  listAliases,
  deleteAlias,
  listCustomers,
  createCustomer,
  getCustomerTransactions,
  settleCustomerPayment,
};

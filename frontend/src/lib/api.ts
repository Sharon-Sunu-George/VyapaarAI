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
  expiry_date?: string;
}

export interface InventoryItemPatch {
  canonical_name?: string;
  category?: string;
  unit?: string;
  stock_qty?: number;
  unit_price?: number;
  low_stock_threshold?: number;
  expiry_date?: string | null;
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

export function saveOfflineOrder(order: Order): void {
  const existing = readLocalJson<Order>("vyapaar_counter_orders").filter(
    (o) => o.id !== order.id,
  );
  writeLocalJson("vyapaar_counter_orders", [order, ...existing]);
}

/** GET /api/orders?status=... */
export async function listOrders(
  status: OrderStatus | "all" = "all",
): Promise<Order[]> {
  try {
    const query =
      status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
    return await requestJson<Order[]>(`/api/orders${query}`);
  } catch {
    const counter = readLocalJson<Order>("vyapaar_counter_orders");
    const online = readLocalJson<{
      id: number;
      order_number: string;
      customer_name: string;
      payment_mode: string;
      total_amount: number;
      created_at: string;
      items: { matched_name: string; quantity: number; unit: string; line_total: number }[];
    }>("vyapaar_online_orders");
    const mappedOnline: Order[] = online.map((o) => ({
      id: o.id,
      order_number: o.order_number,
      customer_id: null,
      customer_name: o.customer_name,
      source_type: "text_paste",
      raw_input_ref: "",
      status: "confirmed",
      payment_mode: (o.payment_mode as Order["payment_mode"]) || "upi",
      total_amount: o.total_amount,
      created_at: o.created_at,
      items: o.items.map((it, idx) => ({
        id: idx + 1,
        order_id: o.id,
        raw_text: it.matched_name,
        inventory_item_id: null,
        matched_name: it.matched_name,
        quantity: it.quantity,
        unit: it.unit,
        unit_price: it.quantity ? it.line_total / it.quantity : 0,
        line_total: it.line_total,
        confidence: "high",
        was_corrected: false,
      })),
    }));
    const all = [...counter, ...mappedOnline];
    if (status && status !== "all") {
      return all.filter((o) => o.status === status);
    }
    return all;
  }
}

/** GET /api/insights/dashboard */
export async function getDashboardInsights(): Promise<DashboardInsights> {
  try {
    return await requestJson<DashboardInsights>("/api/insights/dashboard");
  } catch {
    const inv = readLocalJson<InventoryItem>(INVENTORY_STORAGE_KEY);
    const cust = readLocalCustomers();
    const aliases = readLocalJson<MerchantAlias>(ALIASES_STORAGE_KEY);
    const online = readLocalJson<{ total_amount: number; payment_mode: string }>(
      "vyapaar_online_orders",
    );
    const settlements = readLocalJson<{ amount: number; mode: "cash" | "upi" }>(
      "vyapaar_settlements",
    );
    const lowStock = inv.filter(
      (i) => i.stock_qty <= i.low_stock_threshold,
    );
    const totalUdhaar = cust.reduce((s, c) => s + c.current_balance, 0);
    const cash =
      online
        .filter((o) => (o.payment_mode || "").toLowerCase() === "cash")
        .reduce((s, o) => s + o.total_amount, 0) +
      settlements
        .filter((s) => (s.mode || "").toLowerCase() === "cash")
        .reduce((sum, s) => sum + s.amount, 0);
    const upi =
      online
        .filter((o) => (o.payment_mode || "").toLowerCase() === "upi")
        .reduce((s, o) => s + o.total_amount, 0) +
      settlements
        .filter((s) => (s.mode || "").toLowerCase() === "upi")
        .reduce((sum, s) => sum + s.amount, 0);
    const udhaarFromOrders = online
      .filter((o) => {
        const m = (o.payment_mode || "").toLowerCase();
        return m === "udhaar" || m === "credit" || m === "khata";
      })
      .reduce((s, o) => s + o.total_amount, 0);
    const udhaar = Math.max(udhaarFromOrders, totalUdhaar);
    return {
      today_revenue: cash + upi + udhaar,
      payment_split: { cash, upi, udhaar },
      pending_reviews_count: 0,
      low_stock_count: lowStock.length,
      low_stock_items: lowStock,
      top_moving_skus: [],
      auto_match_rate: aliases.length > 0 ? 94 : 0,
      total_aliases_count: aliases.length,
      total_udhaar_outstanding: totalUdhaar,
    };
  }
}

/** POST /api/seed */
export async function seedDatabase(): Promise<SeedResponse> {
  try {
    return await requestJson<SeedResponse>("/api/seed", { method: "POST" });
  } catch {
    const sampleInventory: InventoryItem[] = [
    {
      id: 101,
      sku: "SKU-CHINI-1K",
      canonical_name: "Uttam Sugar (Chini) 1kg",
      category: "Groceries & Staples",
      unit: "kg",
      unit_price: 48,
      stock_qty: 42,
      low_stock_threshold: 10,
      updated_at: new Date().toISOString(),
      is_low_stock: false,
      expiry_date: "2027-06-15",
    },
    {
      id: 102,
      sku: "SKU-ATTA-5K",
      canonical_name: "Aashirvaad Chakki Atta 5kg",
      category: "Groceries & Staples",
      unit: "pkt",
      unit_price: 245,
      stock_qty: 18,
      low_stock_threshold: 5,
      updated_at: new Date().toISOString(),
      is_low_stock: false,
      expiry_date: "2027-03-20",
    },
    {
      id: 103,
      sku: "SKU-BUTTER-100G",
      canonical_name: "Amul Butter 100g",
      category: "Dairy & Bakery",
      unit: "pkt",
      unit_price: 58,
      stock_qty: 15,
      low_stock_threshold: 5,
      updated_at: new Date().toISOString(),
      is_low_stock: false,
      expiry_date: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
    },
    {
      id: 104,
      sku: "SKU-MILK-500ML",
      canonical_name: "Amul Taaza Milk 500ml",
      category: "Dairy & Bakery",
      unit: "pkt",
      unit_price: 27,
      stock_qty: 30,
      low_stock_threshold: 8,
      updated_at: new Date().toISOString(),
      is_low_stock: false,
      expiry_date: new Date(Date.now() - 1 * 86400000).toISOString().slice(0, 10),
    },
    {
      id: 105,
      sku: "SKU-MAGGI-70G",
      canonical_name: "Maggi Masala Noodles 70g",
      category: "Snacks & Beverages",
      unit: "pkt",
      unit_price: 14,
      stock_qty: 60,
      low_stock_threshold: 12,
      updated_at: new Date().toISOString(),
      is_low_stock: false,
      expiry_date: "2027-09-01",
    },
    {
      id: 106,
      sku: "SKU-DAL-1K",
      canonical_name: "Tata Sampann Toor Dal 1kg",
      category: "Groceries & Staples",
      unit: "kg",
      unit_price: 168,
      stock_qty: 3,
      low_stock_threshold: 5,
      updated_at: new Date().toISOString(),
      is_low_stock: true,
      expiry_date: "2027-08-10",
    },
  ];
  writeLocalJson(INVENTORY_STORAGE_KEY, sampleInventory);

  const sampleCustomers: Customer[] = [
    {
      id: 201,
      name: "Suresh Sharma",
      phone: "9820112233",
      current_balance: 1240,
      credit_limit: 5000,
      updated_at: new Date().toISOString(),
    },
    {
      id: 202,
      name: "Anita Verma",
      phone: "9819445566",
      current_balance: 480,
      credit_limit: 3000,
      updated_at: new Date().toISOString(),
    },
    {
      id: 203,
      name: "Rajesh Tiwari",
      phone: "9769887766",
      current_balance: 2150,
      credit_limit: 5000,
      updated_at: new Date().toISOString(),
    },
  ];
  writeLocalCustomers(sampleCustomers);

  const sampleOnlineOrders = [
    {
      id: 301,
      order_number: "ORD-20261213-ONL1",
      customer_name: "Online Customer",
      phone: "9820554433",
      delivery_note: "Flat 402, Shanti Residency",
      delivery_otp: "4829",
      delivery_status: "pending_delivery",
      payment_mode: "upi",
      total_amount: 315,
      created_at: new Date().toISOString(),
      items: [
        { matched_name: "Aashirvaad Chakki Atta 5kg", quantity: 1, unit: "pkt", line_total: 245 },
        { matched_name: "Maggi Masala Noodles 70g", quantity: 5, unit: "pkt", line_total: 70 },
      ],
    },
  ];
  writeLocalJson("vyapaar_online_orders", sampleOnlineOrders);

  return {
    message: "Loaded sample Kirana data across all tabs (offline mode).",
    inventory_count: sampleInventory.length,
    aliases_count: 0,
    customers_count: sampleCustomers.length,
    orders_count: 1,
  };
  }
}

const INVENTORY_STORAGE_KEY = "vyapaar_inventory";
const ALIASES_STORAGE_KEY = "vyapaar_aliases";

function readLocalJson<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocalJson<T>(key: string, data: T[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore
  }
}

/** GET /api/inventory?search=... */
export async function listInventory(
  search?: string,
): Promise<InventoryItem[]> {
  const local = readLocalJson<InventoryItem>(INVENTORY_STORAGE_KEY);
  try {
    const query =
      search && search.trim()
        ? `?search=${encodeURIComponent(search.trim())}`
        : "";
    const remote = await requestJson<InventoryItem[]>(`/api/inventory${query}`);
    if (!search) {
      const byId = new Map<number, InventoryItem>();
      for (const it of local) byId.set(it.id, it);
      for (const it of remote) byId.set(it.id, it);
      const merged = Array.from(byId.values());
      writeLocalJson(INVENTORY_STORAGE_KEY, merged);
      return merged;
    }
    return remote;
  } catch {
    if (!search || !search.trim()) return local;
    const q = search.trim().toLowerCase();
    return local.filter(
      (i) =>
        i.canonical_name.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q),
    );
  }
}

/** POST /api/inventory */
export async function createInventoryItem(
  input: InventoryItemCreateInput,
): Promise<InventoryItem> {
  let created: InventoryItem;
  try {
    created = await requestJson<InventoryItem>("/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    created = {
      id: Date.now(),
      sku: input.sku,
      canonical_name: input.canonical_name,
      category: input.category ?? "General",
      unit: input.unit ?? "pcs",
      unit_price: input.unit_price,
      stock_qty: input.stock_qty,
      low_stock_threshold: input.low_stock_threshold ?? 5,
      updated_at: new Date().toISOString(),
      is_low_stock: input.stock_qty <= (input.low_stock_threshold ?? 5),
    };
  }
  const existing = readLocalJson<InventoryItem>(INVENTORY_STORAGE_KEY).filter(
    (i) => i.id !== created.id,
  );
  writeLocalJson(INVENTORY_STORAGE_KEY, [created, ...existing]);
  return created;
}

/** PATCH /api/inventory/{id} */
export async function updateInventoryItem(
  id: number,
  patch: InventoryItemPatch,
): Promise<InventoryItem> {
  try {
    const updated = await requestJson<InventoryItem>(`/api/inventory/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const existing = readLocalJson<InventoryItem>(INVENTORY_STORAGE_KEY).map(
      (i) => (i.id === id ? updated : i),
    );
    writeLocalJson(INVENTORY_STORAGE_KEY, existing);
    return updated;
  } catch {
    const existing = readLocalJson<InventoryItem>(INVENTORY_STORAGE_KEY);
    const target = existing.find((i) => i.id === id);
    if (!target) throw new Error("Item not found");
    const updated = { ...target, ...patch, updated_at: new Date().toISOString() };
    writeLocalJson(
      INVENTORY_STORAGE_KEY,
      existing.map((i) => (i.id === id ? updated : i)),
    );
    return updated;
  }
}

/** DELETE /api/inventory/{id} */
export async function deleteInventoryItem(id: number): Promise<void> {
  try {
    await requestJson<{ deleted: boolean; id: number }>(`/api/inventory/${id}`, {
      method: "DELETE",
    });
  } catch {
    // ignore if offline
  }
  const existing = readLocalJson<InventoryItem>(INVENTORY_STORAGE_KEY).filter(
    (i) => i.id !== id,
  );
  writeLocalJson(INVENTORY_STORAGE_KEY, existing);
}

/** GET /api/aliases */
export async function listAliases(): Promise<MerchantAlias[]> {
  const local = readLocalJson<MerchantAlias>(ALIASES_STORAGE_KEY);
  try {
    const remote = await requestJson<MerchantAlias[]>("/api/aliases");
    const byId = new Map<number, MerchantAlias>();
    for (const a of local) byId.set(a.id, a);
    for (const a of remote) byId.set(a.id, a);
    const merged = Array.from(byId.values());
    writeLocalJson(ALIASES_STORAGE_KEY, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function createAlias(input: {
  raw_alias: string;
  inventory_item_id: number;
  canonical_name: string;
}): Promise<MerchantAlias> {
  const normalized = input.raw_alias.trim().toLowerCase();
  try {
    const remote = await requestJson<MerchantAlias>("/api/aliases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        raw_alias: normalized,
        inventory_item_id: input.inventory_item_id,
      }),
    });
    const existing = readLocalJson<MerchantAlias>(ALIASES_STORAGE_KEY).filter(
      (a) => a.raw_alias !== normalized,
    );
    writeLocalJson(ALIASES_STORAGE_KEY, [remote, ...existing]);
    return remote;
  } catch {
    const existing = readLocalJson<MerchantAlias>(ALIASES_STORAGE_KEY);
    const found = existing.find((a) => a.raw_alias === normalized);
    const aliasObj: MerchantAlias = found
      ? {
          ...found,
          inventory_item_id: input.inventory_item_id,
          canonical_name: input.canonical_name,
          usage_count: found.usage_count + 1,
          confidence_score: Math.min(0.99, found.confidence_score + 0.03),
          last_used_at: new Date().toISOString(),
        }
      : {
          id: Date.now(),
          raw_alias: normalized,
          inventory_item_id: input.inventory_item_id,
          canonical_name: input.canonical_name,
          confidence_score: 0.92,
          usage_count: 1,
          last_used_at: new Date().toISOString(),
        };
    const next = [aliasObj, ...existing.filter((a) => a.raw_alias !== normalized)];
    writeLocalJson(ALIASES_STORAGE_KEY, next);
    return aliasObj;
  }
}

/** DELETE /api/aliases/{id} */
export async function deleteAlias(id: number): Promise<void> {
  try {
    await requestJson<{ deleted: boolean; id: number }>(`/api/aliases/${id}`, {
      method: "DELETE",
    });
  } catch {
    // ignore if offline
  }
  const existing = readLocalJson<MerchantAlias>(ALIASES_STORAGE_KEY).filter(
    (a) => a.id !== id,
  );
  writeLocalJson(ALIASES_STORAGE_KEY, existing);
}

const CUSTOMERS_STORAGE_KEY = "vyapaar_customers";

function readLocalCustomers(): Customer[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CUSTOMERS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Customer[]) : [];
  } catch {
    return [];
  }
}

function writeLocalCustomers(customers: Customer[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      CUSTOMERS_STORAGE_KEY,
      JSON.stringify(customers),
    );
  } catch {
    // ignore storage quota errors
  }
}

/** GET /api/customers */
export async function listCustomers(): Promise<Customer[]> {
  const local = readLocalCustomers();
  try {
    const remote = await requestJson<Customer[]>("/api/customers");
    const byId = new Map<number, Customer>();
    for (const c of local) byId.set(c.id, c);
    for (const c of remote) byId.set(c.id, c);
    const merged = Array.from(byId.values());
    writeLocalCustomers(merged);
    return merged;
  } catch {
    return local;
  }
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
  let updated: Customer;
  try {
    updated = await requestJson<Customer>(
      `/api/customers/${customerId}/settle`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: input.amount,
          note: input.note ?? "Udhaar payment received",
        }),
      },
    );
  } catch {
    const local = readLocalCustomers();
    const target = local.find((c) => c.id === customerId);
    if (!target) {
      throw new Error("Customer not found.");
    }
    updated = {
      ...target,
      current_balance: Math.max(
        0,
        Math.round((target.current_balance - input.amount) * 100) / 100,
      ),
      updated_at: new Date().toISOString(),
    };
  }
  const next = readLocalCustomers().map((c) =>
    c.id === customerId ? updated : c,
  );
  writeLocalCustomers(next);
  return updated;
}

/** POST /api/customers */
export async function createCustomer(input: {
  name: string;
  phone: string;
  credit_limit?: number;
}): Promise<Customer> {
  let created: Customer;
  try {
    created = await requestJson<Customer>("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    created = {
      id: Date.now(),
      name: input.name,
      phone: input.phone,
      current_balance: 0,
      credit_limit: input.credit_limit ?? 5000,
      updated_at: new Date().toISOString(),
    };
  }
  const existing = readLocalCustomers().filter((c) => c.id !== created.id);
  writeLocalCustomers([created, ...existing]);
  return created;
}

/** PATCH /api/customers/{id} */
export async function updateCustomer(
  customerId: number,
  input: { name?: string; phone?: string; credit_limit?: number },
): Promise<Customer> {
  let updated: Customer;
  try {
    updated = await requestJson<Customer>(`/api/customers/${customerId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    const local = readLocalCustomers();
    const target = local.find((c) => c.id === customerId);
    if (!target) {
      throw new Error("Customer not found.");
    }
    updated = {
      ...target,
      ...input,
      updated_at: new Date().toISOString(),
    };
  }
  const next = readLocalCustomers().map((c) =>
    c.id === customerId ? updated : c,
  );
  writeLocalCustomers(next);
  return updated;
}

/** POST /api/customers/{id}/udhaar */
export async function recordCustomerUdhaar(
  customerId: number,
  input: SettlePaymentInput,
): Promise<Customer> {
  let updated: Customer;
  try {
    updated = await requestJson<Customer>(
      `/api/customers/${customerId}/udhaar`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: input.amount,
          note: input.note ?? "Manual Udhaar entry",
        }),
      },
    );
  } catch {
    const local = readLocalCustomers();
    const target = local.find((c) => c.id === customerId);
    if (!target) {
      throw new Error("Customer not found.");
    }
    updated = {
      ...target,
      current_balance: Math.round((target.current_balance + input.amount) * 100) / 100,
      updated_at: new Date().toISOString(),
    };
  }
  const next = readLocalCustomers().map((c) =>
    c.id === customerId ? updated : c,
  );
  writeLocalCustomers(next);
  return updated;
}

/** GET /api/health */
export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`);
    return res.ok;
  } catch {
    return false;
  }
}

export interface HealthStatus {
  online: boolean;
  customModelLive: boolean;
}

/** GET /api/health with hosted custom model status */
export async function checkHealthStatus(): Promise<HealthStatus> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`);
    if (!res.ok) return { online: false, customModelLive: false };
    const data = (await res.json()) as { custom_model_live?: boolean };
    return {
      online: true,
      customModelLive: Boolean(data.custom_model_live),
    };
  } catch {
    return { online: false, customModelLive: false };
  }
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
  deleteInventoryItem,
  saveOfflineOrder,
  listAliases,
  createAlias,
  deleteAlias,
  listCustomers,
  createCustomer,
  updateCustomer,
  getCustomerTransactions,
  settleCustomerPayment,
  recordCustomerUdhaar,
  checkHealth,
  checkHealthStatus,
};

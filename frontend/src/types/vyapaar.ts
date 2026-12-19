export type SourceType = "image_parchi" | "voice_note" | "text_paste" | "manual";
export type OrderStatus = "pending_review" | "confirmed" | "cancelled";
export type PaymentMode = "cash" | "upi" | "udhaar";
export type ConfidenceLevel = "high" | "medium" | "low";

export type WorkspaceTab = "overview" | "new-order" | "orders" | "inventory" | "khata";

export interface InventoryItem {
  id: number;
  sku: string;
  canonical_name: string;
  category: string;
  unit: string;
  unit_price: number;
  stock_qty: number;
  low_stock_threshold: number;
  updated_at: string;
  is_low_stock: boolean;
  brand?: string | null;
  subcategory?: string | null;
  pack_sizes?: string | null;
  search_keywords?: string | null;
  expiry_date?: string | null;
}

export interface MerchantAlias {
  id: number;
  raw_alias: string;
  inventory_item_id: number;
  canonical_name: string;
  confidence_score: number;
  usage_count: number;
  last_used_at: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  current_balance: number;
  credit_limit: number;
  updated_at: string;
}

export interface LedgerTransaction {
  id: number;
  customer_id: number;
  order_id: number | null;
  type: "debit_order" | "credit_payment";
  amount: number;
  note: string;
  created_at: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  raw_text: string;
  inventory_item_id: number | null;
  matched_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  line_total: number;
  confidence: ConfidenceLevel;
  was_corrected: boolean;
}

export interface Order {
  id: number;
  order_number: string;
  customer_id: number | null;
  customer_name: string | null;
  source_type: SourceType;
  raw_input_ref: string;
  status: OrderStatus;
  payment_mode: PaymentMode;
  total_amount: number;
  created_at: string;
  items: OrderItem[];
}

export interface ExtractOrderResponse {
  order: Order;
  extracted_text: string;
  memory_matches: number;
  needs_review_count: number;
}

export interface ConfirmOrderItemInput {
  raw_text: string;
  inventory_item_id: number | null;
  matched_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  was_corrected: boolean;
}

export interface ConfirmOrderRequest {
  customer_id: number | null;
  payment_mode: PaymentMode;
  items: ConfirmOrderItemInput[];
}

export interface ConfirmOrderResponse {
  order: Order;
  aliases_learned: number;
}

export interface PaymentSplit {
  cash: number;
  upi: number;
  udhaar: number;
}

export interface TopMovingSKU {
  inventory_item_id: number | null;
  name: string;
  qty_sold: number;
  revenue: number;
}

export interface DashboardInsights {
  today_revenue: number;
  payment_split: PaymentSplit;
  pending_reviews_count: number;
  low_stock_count: number;
  low_stock_items: InventoryItem[];
  top_moving_skus: TopMovingSKU[];
  auto_match_rate: number;
  total_aliases_count: number;
  total_udhaar_outstanding: number;
}

export interface SeedResponse {
  message: string;
  inventory_count: number;
  aliases_count: number;
  customers_count: number;
  orders_count: number;
}

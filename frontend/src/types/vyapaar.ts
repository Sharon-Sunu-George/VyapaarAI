export type ExtractionPaymentStatus = "paid" | "pending" | "unknown";
export type PaymentStatus = "paid" | "pending";
export type ItemStatus = "clear" | "ambiguous";
export type OrderSourceType = "text" | "image";

export interface ExtractedOrderItem {
  raw_term: string;
  product_name: string;
  quantity: number | null;
  unit: string | null;
  status: ItemStatus;
  resolved_via_memory: boolean;
  memory_note: string | null;
}

export interface ExtractionResult {
  customer_name: string | null;
  payment_status: ExtractionPaymentStatus;
  notes: string | null;
  items: ExtractedOrderItem[];
}

export interface ImageExtractionResult {
  extracted_text: string;
  extraction: ExtractionResult;
}

export interface EditableReviewItem extends ExtractedOrderItem {
  save_alias: boolean;
}

export interface ConfirmOrderItem {
  raw_term: string | null;
  product_name: string;
  quantity: number | null;
  unit: string | null;
  save_alias: boolean;
}

export interface ConfirmOrderRequest {
  customer_name: string;
  raw_input: string;
  source_type: OrderSourceType;
  payment_status: PaymentStatus;
  notes: string | null;
  items: ConfirmOrderItem[];
}

export interface ProductAlias {
  id: number;
  alias_term: string;
  canonical_name: string;
  usage_count: number;
}

export interface TopProduct {
  product_name: string;
  quantity: number;
  unit: string | null;
}

export interface DashboardInsights {
  total_orders: number;
  pending_payments: number;
  learned_aliases_count: number;
  top_products: TopProduct[];
}

export interface OrderItem {
  id: number;
  item_name: string;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  line_total: number | null;
}

export interface OrderResponse {
  id: number;
  customer_name: string;
  payment_status: PaymentStatus;
  total_amount: number;
  item_count: number;
  created_at: string;
  items: OrderItem[];
}

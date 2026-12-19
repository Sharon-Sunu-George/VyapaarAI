from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


SourceType = Literal["image_parchi", "voice_note", "text_paste", "manual"]
OrderStatus = Literal["pending_review", "confirmed", "cancelled"]
PaymentMode = Literal["cash", "upi", "udhaar"]
ConfidenceLevel = Literal["high", "medium", "low"]


# --- Merchant Profile ---
class MerchantProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    shop_name: str
    owner_name: str
    upi_id: str
    gstin: Optional[str] = None
    created_at: datetime


# --- Inventory ---
class InventoryItemBase(BaseModel):
    sku: str
    canonical_name: str
    category: str = "General"
    unit: str = "pcs"
    unit_price: float = Field(ge=0)
    stock_qty: float = Field(ge=0)
    low_stock_threshold: float = Field(default=5.0, ge=0)
    brand: Optional[str] = None
    subcategory: Optional[str] = None
    pack_sizes: Optional[str] = None
    search_keywords: Optional[str] = None
    expiry_date: Optional[str] = None


class InventoryItemCreate(InventoryItemBase):
    pass


class InventoryItemUpdate(BaseModel):
    canonical_name: Optional[str] = None
    category: Optional[str] = None
    unit: Optional[str] = None
    unit_price: Optional[float] = Field(default=None, ge=0)
    stock_qty: Optional[float] = Field(default=None, ge=0)
    low_stock_threshold: Optional[float] = Field(default=None, ge=0)
    brand: Optional[str] = None
    subcategory: Optional[str] = None
    pack_sizes: Optional[str] = None
    search_keywords: Optional[str] = None
    expiry_date: Optional[str] = None


class InventoryItemRead(InventoryItemBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    updated_at: datetime
    is_low_stock: bool = False


# --- Merchant Aliases ---
class MerchantAliasRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    raw_alias: str
    inventory_item_id: int
    canonical_name: str = ""
    confidence_score: float
    usage_count: int
    last_used_at: datetime


# --- Customers & Khata Ledger ---
class CustomerBase(BaseModel):
    name: str
    phone: str = ""
    credit_limit: float = Field(default=5000.0, ge=0)


class CustomerCreate(CustomerBase):
    current_balance: float = 0.0


class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    credit_limit: Optional[float] = Field(default=None, ge=0)


class CustomerRead(CustomerBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    current_balance: float
    updated_at: datetime


class LedgerTransactionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    customer_id: int
    order_id: Optional[int] = None
    type: Literal["debit_order", "credit_payment"]
    amount: float
    note: str
    created_at: datetime


class SettlePaymentRequest(BaseModel):
    amount: float = Field(gt=0)
    note: str = "Udhaar payment received"


# --- Order Extraction & Review ---
class OrderItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    raw_text: str
    inventory_item_id: Optional[int] = None
    matched_name: str
    quantity: float
    unit: str
    unit_price: float
    line_total: float
    confidence: ConfidenceLevel
    was_corrected: bool


class OrderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_number: str
    customer_id: Optional[int] = None
    customer_name: Optional[str] = None
    source_type: SourceType
    raw_input_ref: str
    status: OrderStatus
    payment_mode: PaymentMode
    total_amount: float
    created_at: datetime
    items: list[OrderItemRead] = []


class ExtractOrderResponse(BaseModel):
    order: OrderRead
    extracted_text: str
    memory_matches: int
    needs_review_count: int


class ConfirmOrderItemInput(BaseModel):
    raw_text: str
    inventory_item_id: Optional[int] = None
    matched_name: str
    quantity: float = Field(gt=0)
    unit: str = "pcs"
    unit_price: float = Field(ge=0)
    was_corrected: bool = False


class ConfirmOrderRequest(BaseModel):
    customer_id: Optional[int] = None
    payment_mode: PaymentMode = "cash"
    items: list[ConfirmOrderItemInput]


class ConfirmOrderResponse(BaseModel):
    order: OrderRead
    aliases_learned: int


# --- Dashboard Insights ---
class PaymentSplit(BaseModel):
    cash: float
    upi: float
    udhaar: float


class TopMovingSKU(BaseModel):
    inventory_item_id: Optional[int] = None
    name: str
    qty_sold: float
    revenue: float


class DashboardInsightsResponse(BaseModel):
    today_revenue: float
    payment_split: PaymentSplit
    pending_reviews_count: int
    low_stock_count: int
    low_stock_items: list[InventoryItemRead]
    top_moving_skus: list[TopMovingSKU]
    auto_match_rate: float
    total_aliases_count: int
    total_udhaar_outstanding: float


class SeedResponse(BaseModel):
    message: str
    inventory_count: int
    aliases_count: int
    customers_count: int
    orders_count: int

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class StrictSchema(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class ExtractionItem(StrictSchema):
    raw_term: str
    product_name: str
    quantity: Optional[float] = None
    unit: Optional[str] = None
    status: Literal["clear", "ambiguous"]
    resolved_via_memory: bool = False
    memory_note: Optional[str] = None


class ExtractionResult(StrictSchema):
    customer_name: Optional[str] = None
    payment_status: Literal["paid", "pending", "unknown"]
    notes: Optional[str] = None
    items: list[ExtractionItem]


class ExtractImageResponse(StrictSchema):
    extracted_text: str
    extraction: ExtractionResult


class ExtractRequest(StrictSchema):
    raw_text: str = Field(min_length=1)

    @field_validator("raw_text")
    @classmethod
    def raw_text_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("raw_text must not be blank")
        return value


class ConfirmItem(StrictSchema):
    raw_term: Optional[str] = None
    product_name: str = Field(min_length=1)
    quantity: Optional[float] = None
    unit: Optional[str] = None
    save_alias: bool


class ConfirmOrderRequest(StrictSchema):
    customer_name: str = Field(min_length=1)
    raw_input: str = Field(min_length=1)
    source_type: Literal["text", "image"]
    payment_status: Literal["paid", "pending"]
    notes: Optional[str] = None
    items: list[ConfirmItem]


class OrderItemRead(StrictSchema):
    model_config = ConfigDict(from_attributes=True, extra="forbid", strict=True)

    id: int
    order_id: int
    raw_term: str
    product_name: str
    quantity: Optional[float]
    unit: Optional[str]
    confidence: Literal["confirmed", "ambiguous"]


class OrderRead(StrictSchema):
    model_config = ConfigDict(from_attributes=True, extra="forbid", strict=True)

    id: int
    customer_name: str
    raw_input: str
    source_type: Literal["text", "image"]
    payment_status: Literal["paid", "pending"]
    notes: Optional[str]
    created_at: datetime
    items: list[OrderItemRead]


class ProductAliasRead(StrictSchema):
    model_config = ConfigDict(from_attributes=True, extra="forbid", strict=True)

    id: int
    alias_term: str
    canonical_name: str
    usage_count: int
    updated_at: datetime


class TopProduct(StrictSchema):
    product: str
    orders: int


class DashboardInsights(StrictSchema):
    total_orders: int
    pending_payments: int
    learned_aliases_count: int
    top_products: list[TopProduct]

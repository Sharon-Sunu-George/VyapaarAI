from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from database import get_db
from models import (
    Customer,
    InventoryItem,
    LedgerTransaction,
    MerchantAlias,
    Order,
    OrderItem,
)
from services.adaption_client import (
    extract_image_with_gemini,
    extract_order_with_adaption,
)
from services.memory import match_item_with_memory, upsert_merchant_alias

router = APIRouter(prefix="/api", tags=["orders"])


class ExtractOrderJSON(BaseModel):
    raw_text: str = Field(min_length=1)
    customer_name: Optional[str] = None
    payment_mode: Optional[Literal["cash", "upi", "udhaar"]] = None


class ConfirmItemInput(BaseModel):
    id: Optional[int] = None
    inventory_item_id: Optional[int] = None
    raw_name: str
    resolved_name: str = Field(min_length=1)
    quantity: float = Field(gt=0)
    unit: str = "piece"
    unit_price: float = Field(ge=0, default=0.0)
    save_alias: bool = True


class ConfirmOrderInput(BaseModel):
    customer_name: str = Field(min_length=1)
    customer_id: Optional[int] = None
    payment_mode: Literal["cash", "upi", "udhaar"] = "cash"
    notes: Optional[str] = None
    items: list[ConfirmItemInput] = Field(min_length=1)


def _infer_customer_and_payment(raw_text: str) -> tuple[str, str]:
    lower = raw_text.lower()
    payment = "cash"
    if any(k in lower for k in ["udhaar", "udhar", "credit", "baaki", "account"]):
        payment = "udhaar"
    elif any(k in lower for k in ["gpay", "upi", "phonepe", "paytm", "paid"]):
        payment = "upi"

    customer = "Walk-in Customer"
    if ":" in raw_text.split("\n")[0]:
        candidate = raw_text.split(":", 1)[0].strip()
        if 1 <= len(candidate) <= 40:
            customer = candidate.replace("avare", "").strip() or "Walk-in Customer"
    return customer, payment


@router.post("/orders/extract")
async def extract_order(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    content_type = request.headers.get("content-type", "")
    text = ""
    source_type = "text"
    customer_override: Optional[str] = None
    payment_override: Optional[str] = None

    if "application/json" in content_type:
        body = await request.json()
        if isinstance(body, str):
            text = body
        else:
            payload = ExtractOrderJSON.model_validate(body)
            text = payload.raw_text
            customer_override = payload.customer_name
            payment_override = payload.payment_mode
    elif "text/plain" in content_type:
        text = (await request.body()).decode("utf-8", errors="ignore")
    else:
        form = await request.form()
        raw_text_val = form.get("raw_text")
        file_val = form.get("file")
        if isinstance(raw_text_val, str):
            text = raw_text_val
        if isinstance(file_val, UploadFile):
            source_type = "image"
            file_bytes = await file_val.read()
            text, raw_items, extraction_source = extract_image_with_gemini(
                file_bytes, file_val.content_type or "image/jpeg"
            )

    if not text.strip():
        raise HTTPException(status_code=422, detail="Order text cannot be empty.")

    if source_type != "image":
        raw_items, extraction_source = extract_order_with_adaption(text)
    inferred_customer, inferred_payment = _infer_customer_and_payment(text)

    customer_name = customer_override or inferred_customer
    payment_mode = payment_override or inferred_payment

    order = Order(
        customer_name=customer_name,
        raw_input=text,
        source_type=source_type,
        status="pending_review",
        payment_mode=payment_mode,
        total_amount=0.0,
    )
    db.add(order)
    await db.flush()

    total_amount = 0.0
    response_items = []
    for raw in raw_items:
        match = await match_item_with_memory(db, raw["raw_name"])
        qty = float(raw.get("quantity", 1.0))
        unit_price = float(match["unit_price"])
        line_total = round(qty * unit_price, 2)
        total_amount += line_total

        oi = OrderItem(
            order_id=order.id,
            inventory_item_id=match["inventory_item_id"],
            raw_name=raw["raw_name"],
            resolved_name=match["resolved_name"],
            quantity=qty,
            unit=raw.get("unit", "piece"),
            unit_price=unit_price,
            line_total=line_total,
            confidence=match["confidence"],
            confidence_score=match["confidence_score"],
            matched_via_memory=match["matched_via_memory"],
        )
        db.add(oi)
        await db.flush()
        response_items.append(
            {
                "id": oi.id,
                "inventory_item_id": oi.inventory_item_id,
                "raw_name": oi.raw_name,
                "resolved_name": oi.resolved_name,
                "quantity": oi.quantity,
                "unit": oi.unit,
                "unit_price": oi.unit_price,
                "line_total": oi.line_total,
                "confidence": oi.confidence,
                "confidence_score": oi.confidence_score,
                "matched_via_memory": oi.matched_via_memory,
            }
        )

    order.total_amount = round(total_amount, 2)
    await db.commit()

    return {
        "order_id": order.id,
        "extraction_source": extraction_source,
        "customer_name": order.customer_name,
        "payment_mode": order.payment_mode,
        "status": order.status,
        "total_amount": order.total_amount,
        "raw_input": order.raw_input,
        "items": response_items,
    }


@router.post("/orders/{order_id}/confirm")
async def confirm_order(
    order_id: int,
    payload: ConfirmOrderInput,
    db: AsyncSession = Depends(get_db),
):
    order = await db.scalar(
        select(Order).options(selectinload(Order.items)).where(Order.id == order_id)
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    customer = None
    if payload.customer_id:
        customer = await db.scalar(
            select(Customer).where(Customer.id == payload.customer_id)
        )
    if not customer:
        customer = await db.scalar(
            select(Customer).where(
                func.lower(Customer.name) == payload.customer_name.strip().lower()
            )
        )
    if not customer:
        customer = Customer(name=payload.customer_name.strip(), current_balance=0.0)
        db.add(customer)
        await db.flush()

    order.customer_id = customer.id
    order.customer_name = customer.name
    order.payment_mode = payload.payment_mode
    order.notes = payload.notes
    order.status = "confirmed"

    # Replace items with human-reviewed items
    for old_item in list(order.items):
        await db.delete(old_item)

    total_amount = 0.0
    learned_aliases: list[str] = []

    for item in payload.items:
        line_total = round(item.quantity * item.unit_price, 2)
        total_amount += line_total

        if item.inventory_item_id:
            inv = await db.scalar(
                select(InventoryItem).where(InventoryItem.id == item.inventory_item_id)
            )
            if inv:
                inv.stock_qty = max(0.0, round(inv.stock_qty - item.quantity, 2))
                if item.save_alias and item.raw_name.strip().lower() != inv.name.strip().lower():
                    learned = await upsert_merchant_alias(db, item.raw_name, inv.id)
                    if learned:
                        learned_aliases.append(f"{learned} -> {inv.name}")

        db.add(
            OrderItem(
                order_id=order.id,
                inventory_item_id=item.inventory_item_id,
                raw_name=item.raw_name,
                resolved_name=item.resolved_name,
                quantity=item.quantity,
                unit=item.unit,
                unit_price=item.unit_price,
                line_total=line_total,
                confidence="high",
                confidence_score=1.0,
                matched_via_memory=False,
            )
        )

    order.total_amount = round(total_amount, 2)

    if payload.payment_mode == "udhaar":
        customer.current_balance = round(customer.current_balance + order.total_amount, 2)
        db.add(
            LedgerTransaction(
                customer_id=customer.id,
                order_id=order.id,
                tx_type="udhaar",
                amount=order.total_amount,
            )
        )

    await db.commit()
    return {
        "order_id": order.id,
        "status": order.status,
        "total_amount": order.total_amount,
        "learned_aliases": learned_aliases,
    }


@router.get("/orders")
async def list_orders(
    search: Optional[str] = None, db: AsyncSession = Depends(get_db)
):
    stmt = (
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.status == "confirmed")
    )
    if search and search.strip():
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(Order.customer_name.ilike(term), Order.raw_input.ilike(term))
        )
    stmt = stmt.order_by(Order.created_at.desc(), Order.id.desc())
    orders = (await db.scalars(stmt)).all()
    return [
        {
            "id": o.id,
            "customer_name": o.customer_name,
            "raw_input": o.raw_input,
            "source_type": o.source_type,
            "payment_status": "pending" if o.payment_mode == "udhaar" else "paid",
            "payment_mode": o.payment_mode,
            "total_amount": o.total_amount,
            "notes": o.notes,
            "created_at": o.created_at.isoformat(),
            "items": [
                {
                    "id": i.id,
                    "order_id": i.order_id,
                    "raw_term": i.raw_name,
                    "product_name": i.resolved_name,
                    "quantity": i.quantity,
                    "unit": i.unit,
                    "unit_price": i.unit_price,
                    "line_total": i.line_total,
                    "confidence": "confirmed",
                }
                for i in o.items
            ],
        }
        for o in orders
    ]


@router.get("/inventory")
async def list_inventory(db: AsyncSession = Depends(get_db)):
    items = (
        await db.scalars(select(InventoryItem).order_by(InventoryItem.name.asc()))
    ).all()
    return [
        {
            "id": i.id,
            "name": i.name,
            "unit": i.unit,
            "unit_price": i.unit_price,
            "stock_qty": i.stock_qty,
            "low_stock": i.stock_qty <= i.low_stock_threshold,
        }
        for i in items
    ]


@router.get("/aliases")
async def list_aliases(db: AsyncSession = Depends(get_db)):
    stmt = (
        select(MerchantAlias)
        .options(selectinload(MerchantAlias.inventory_item))
        .order_by(MerchantAlias.usage_count.desc(), MerchantAlias.raw_text.asc())
    )
    aliases = (await db.scalars(stmt)).all()
    return [
        {
            "id": a.id,
            "alias_term": a.raw_text,
            "canonical_name": a.inventory_item.name if a.inventory_item else "",
            "usage_count": a.usage_count,
            "updated_at": a.updated_at.isoformat(),
        }
        for a in aliases
    ]


@router.get("/customers")
async def list_customers(db: AsyncSession = Depends(get_db)):
    customers = (
        await db.scalars(
            select(Customer).order_by(Customer.current_balance.desc(), Customer.name.asc())
        )
    ).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "phone": c.phone,
            "current_balance": c.current_balance,
        }
        for c in customers
    ]


@router.get("/insights/dashboard")
async def get_dashboard_insights(db: AsyncSession = Depends(get_db)):
    confirmed = (
        await db.scalars(
            select(Order)
            .options(selectinload(Order.items))
            .where(Order.status == "confirmed")
        )
    ).all()
    total_orders = len(confirmed)
    daily_sales = round(sum(o.total_amount for o in confirmed), 2)
    pending_payments = sum(1 for o in confirmed if o.payment_mode == "udhaar")
    cash_total = round(sum(o.total_amount for o in confirmed if o.payment_mode == "cash"), 2)
    upi_total = round(sum(o.total_amount for o in confirmed if o.payment_mode == "upi"), 2)
    udhaar_total = round(sum(o.total_amount for o in confirmed if o.payment_mode == "udhaar"), 2)

    low_stock_count = (
        await db.scalar(
            select(func.count(InventoryItem.id)).where(
                InventoryItem.stock_qty <= InventoryItem.low_stock_threshold
            )
        )
        or 0
    )
    learned_aliases_count = (
        await db.scalar(select(func.count(MerchantAlias.id))) or 0
    )

    total_items = sum(len(o.items) for o in confirmed)
    matched_items = sum(
        1 for o in confirmed for i in o.items if i.matched_via_memory
    )
    auto_match_rate = (
        round((matched_items / total_items) * 100, 1) if total_items > 0 else 0.0
    )

    return {
        "total_orders": total_orders,
        "daily_sales": daily_sales,
        "pending_payments": pending_payments,
        "cash_total": cash_total,
        "upi_total": upi_total,
        "udhaar_total": udhaar_total,
        "low_stock_count": low_stock_count,
        "learned_aliases_count": learned_aliases_count,
        "auto_match_rate": auto_match_rate,
    }


@router.post("/seed")
async def seed_demo_data(db: AsyncSession = Depends(get_db)):
    existing = await db.scalar(select(func.count(InventoryItem.id)))
    if existing and existing > 0:
        return {"seeded": False, "message": "Database already has inventory items."}

    catalog = [
        ("Aashirvaad Whole Wheat Atta", "kg", 48.0, 40.0, 10.0),
        ("Loose White Sugar", "kg", 44.0, 35.0, 8.0),
        ("Amul Butter 100g", "packet", 58.0, 20.0, 5.0),
        ("Amul Taaza Toned Milk 500ml", "packet", 27.0, 25.0, 6.0),
        ("Maggi 2-Minute Noodles", "packet", 14.0, 60.0, 12.0),
        ("Tata Salt 1kg", "packet", 28.0, 30.0, 5.0),
        ("Toor Dal", "kg", 145.0, 4.0, 5.0),
    ]
    inv_map: dict[str, InventoryItem] = {}
    for name, unit, price, stock, thresh in catalog:
        item = InventoryItem(
            name=name,
            unit=unit,
            unit_price=price,
            stock_qty=stock,
            low_stock_threshold=thresh,
        )
        db.add(item)
        await db.flush()
        inv_map[name] = item

    aliases = [
        ("chini", inv_map["Loose White Sugar"].id, 5),
        ("sugar", inv_map["Loose White Sugar"].id, 3),
        ("amul milk blue", inv_map["Amul Taaza Toned Milk 500ml"].id, 4),
        ("aashirvaad atta", inv_map["Aashirvaad Whole Wheat Atta"].id, 6),
        ("maggi", inv_map["Maggi 2-Minute Noodles"].id, 7),
    ]
    for raw_text, inv_id, count in aliases:
        db.add(
            MerchantAlias(
                raw_text=raw_text, inventory_item_id=inv_id, usage_count=count
            )
        )

    ramesh = Customer(name="Ramesh", phone="9876543210", current_balance=139.0)
    db.add(ramesh)
    await db.commit()
    return {"seeded": True, "message": "Seeded Indian kirana inventory, aliases, and customer."}

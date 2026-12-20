from datetime import datetime, timezone
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import Customer, InventoryItem, LedgerTransaction, Order, OrderItem
from app.schemas import (
    ConfirmOrderRequest,
    ConfirmOrderResponse,
    ExtractOrderResponse,
    OrderRead,
)
from app.services.extractor import (
    extract_text_from_image_bytes,
    normalize_hinglish,
    parse_order_text,
)
from app.services.memory import learn_alias, resolve_item_with_memory

router = APIRouter(prefix="/api/orders", tags=["orders"])


def _to_order_read(order: Order) -> OrderRead:
    return OrderRead(
        id=order.id,
        order_number=order.order_number,
        customer_id=order.customer_id,
        customer_name=order.customer.name if order.customer else "Walk-in Customer",
        source_type=order.source_type,  # type: ignore[arg-type]
        raw_input_ref=order.raw_input_ref,
        status=order.status,  # type: ignore[arg-type]
        payment_mode=order.payment_mode,  # type: ignore[arg-type]
        total_amount=order.total_amount,
        created_at=order.created_at,
        items=order.items,  # type: ignore[arg-type]
    )


@router.post("/extract", response_model=ExtractOrderResponse)
async def extract_order(
    raw_text: Optional[str] = Form(default=None),
    source_type: str = Form(default="text_paste"),
    customer_id: Optional[int] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
    db: AsyncSession = Depends(get_db),
) -> ExtractOrderResponse:
    extracted_text = (raw_text or "").strip()

    if file is not None:
        file_bytes = await file.read()
        if not file_bytes:
            raise HTTPException(status_code=422, detail="Uploaded image is empty.")
        try:
            ocr_text = await run_in_threadpool(extract_text_from_image_bytes, file_bytes)
        except RuntimeError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        if not ocr_text:
            raise HTTPException(
                status_code=422, detail="No readable text found in uploaded image."
            )
        extracted_text = ocr_text
        source_type = "image_parchi"

    if not extracted_text:
        raise HTTPException(
            status_code=422, detail="Provide either raw_text or an image file."
        )

    normalized = normalize_hinglish(extracted_text)
    parsed_items = await parse_order_text(normalized)

    order_number = f"ORD-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"
    order = Order(
        order_number=order_number,
        customer_id=customer_id,
        source_type=source_type,
        raw_input_ref=extracted_text,
        status="pending_review",
        payment_mode="cash",
        total_amount=0.0,
    )

    memory_matches = 0
    needs_review_count = 0
    total_amount = 0.0

    for item in parsed_items:
        resolved = await resolve_item_with_memory(
            db=db,
            raw_name=item["raw_name"],
            raw_text=item["raw_text"],
            qty=item["qty"],
            unit=item["unit"],
        )
        if resolved["inventory_item_id"] is not None:
            memory_matches += 1
        if resolved["confidence"] in ("medium", "low"):
            needs_review_count += 1
        total_amount += resolved["line_total"]

        order.items.append(
            OrderItem(
                raw_text=item["raw_text"],
                inventory_item_id=resolved["inventory_item_id"],
                matched_name=resolved["matched_name"],
                quantity=resolved.get("quantity", item["qty"]),
                unit=resolved["unit"],
                unit_price=resolved["unit_price"],
                line_total=resolved["line_total"],
                confidence=resolved["confidence"],
                was_corrected=False,
            )
        )

    order.total_amount = round(total_amount, 2)
    db.add(order)
    await db.commit()

    # Reload with relationships
    stmt = (
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.customer))
        .where(Order.id == order.id)
    )
    saved_order = (await db.execute(stmt)).scalars().one()

    return ExtractOrderResponse(
        order=_to_order_read(saved_order),
        extracted_text=extracted_text,
        memory_matches=memory_matches,
        needs_review_count=needs_review_count,
    )


@router.post("/{order_id}/confirm", response_model=ConfirmOrderResponse)
async def confirm_order(
    order_id: int,
    payload: ConfirmOrderRequest,
    db: AsyncSession = Depends(get_db),
) -> ConfirmOrderResponse:
    stmt = (
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.customer))
        .where(Order.id == order_id)
    )
    order = (await db.execute(stmt)).scalars().first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")
    if order.status == "confirmed":
        raise HTTPException(status_code=400, detail="Order is already confirmed.")

    if payload.payment_mode == "udhaar" and payload.customer_id is None:
        raise HTTPException(
            status_code=422, detail="Customer must be selected for Udhaar payment."
        )

    # Clear old items and replace with reviewed items
    order.items.clear()
    await db.flush()

    total_amount = 0.0
    aliases_learned = 0

    for item_in in payload.items:
        # Skip unavailable / unmapped items so they are not added to the final order
        if (
            item_in.inventory_item_id is None
            or "(not available)" in (item_in.matched_name or "").lower()
        ):
            continue

        inv_res = await db.execute(
            select(InventoryItem).where(InventoryItem.id == item_in.inventory_item_id)
        )
        inv = inv_res.scalars().first()
        if not inv or inv.stock_qty <= 0:
            continue

        actual_qty = min(item_in.quantity, inv.stock_qty)
        line_total = round(actual_qty * item_in.unit_price, 2)
        total_amount += line_total

        order.items.append(
            OrderItem(
                raw_text=item_in.raw_text,
                inventory_item_id=item_in.inventory_item_id,
                matched_name=item_in.matched_name,
                quantity=actual_qty,
                unit=item_in.unit,
                unit_price=item_in.unit_price,
                line_total=line_total,
                confidence="high",
                was_corrected=item_in.was_corrected,
            )
        )

        # Deduct stock
        inv.stock_qty = max(0.0, round(inv.stock_qty - actual_qty, 2))

        # Trigger Merchant Memory alias learning if corrected or newly mapped
        if item_in.was_corrected and item_in.raw_text.strip():
            learned = await learn_alias(
                db=db,
                raw_text=item_in.raw_text,
                inventory_item_id=item_in.inventory_item_id,
            )
            if learned:
                aliases_learned += 1

    order.customer_id = payload.customer_id
    order.payment_mode = payload.payment_mode
    order.total_amount = round(total_amount, 2)
    order.status = "confirmed"

    # Update Khata ledger if udhaar
    if payload.payment_mode == "udhaar" and payload.customer_id is not None:
        cust_res = await db.execute(
            select(Customer).where(Customer.id == payload.customer_id)
        )
        customer = cust_res.scalars().first()
        if not customer:
            raise HTTPException(status_code=404, detail="Customer not found.")
        customer.current_balance = round(customer.current_balance + order.total_amount, 2)
        db.add(
            LedgerTransaction(
                customer_id=customer.id,
                order_id=order.id,
                type="debit_order",
                amount=order.total_amount,
                note=f"Order {order.order_number}",
            )
        )

    await db.commit()

    refreshed = (
        await db.execute(stmt.execution_options(populate_existing=True))
    ).scalars().one()
    return ConfirmOrderResponse(
        order=_to_order_read(refreshed),
        aliases_learned=aliases_learned,
    )


@router.get("", response_model=list[OrderRead])
async def list_orders(
    status: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
) -> list[OrderRead]:
    stmt = (
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.customer))
        .order_by(Order.created_at.desc())
        .limit(limit)
    )
    if status and status != "all":
        stmt = stmt.where(Order.status == status)

    orders = (await db.execute(stmt)).scalars().all()
    return [_to_order_read(o) for o in orders]


@router.get("/{order_id}", response_model=OrderRead)
async def get_order(order_id: int, db: AsyncSession = Depends(get_db)) -> OrderRead:
    stmt = (
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.customer))
        .where(Order.id == order_id)
    )
    order = (await db.execute(stmt)).scalars().first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")
    return _to_order_read(order)

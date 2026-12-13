from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import (
    Customer,
    InventoryItem,
    LedgerTransaction,
    MerchantAlias,
    MerchantProfile,
    Order,
    OrderItem,
)
from app.routers.inventory import _to_inventory_read
from app.schemas import (
    DashboardInsightsResponse,
    PaymentSplit,
    SeedResponse,
    TopMovingSKU,
)

router = APIRouter(prefix="/api", tags=["insights"])


@router.get("/insights/dashboard", response_model=DashboardInsightsResponse)
async def get_dashboard_insights(
    db: AsyncSession = Depends(get_db),
) -> DashboardInsightsResponse:
    # Today's revenue & payment split (confirmed orders)
    confirmed_orders = (
        await db.execute(select(Order).where(Order.status == "confirmed"))
    ).scalars().all()

    cash_total = sum(o.total_amount for o in confirmed_orders if o.payment_mode == "cash")
    upi_total = sum(o.total_amount for o in confirmed_orders if o.payment_mode == "upi")
    udhaar_total = sum(o.total_amount for o in confirmed_orders if o.payment_mode == "udhaar")
    today_revenue = round(cash_total + upi_total + udhaar_total, 2)

    pending_reviews_count = (
        await db.execute(
            select(func.count(Order.id)).where(Order.status == "pending_review")
        )
    ).scalar_one()

    low_stock_models = (
        await db.execute(
            select(InventoryItem)
            .where(InventoryItem.stock_qty <= InventoryItem.low_stock_threshold)
            .order_by(InventoryItem.stock_qty.asc())
        )
    ).scalars().all()

    # Top moving SKUs
    top_sku_rows = (
        await db.execute(
            select(
                OrderItem.inventory_item_id,
                OrderItem.matched_name,
                func.sum(OrderItem.quantity).label("qty_sold"),
                func.sum(OrderItem.line_total).label("revenue"),
            )
            .join(Order, Order.id == OrderItem.order_id)
            .where(Order.status == "confirmed")
            .group_by(OrderItem.inventory_item_id, OrderItem.matched_name)
            .order_by(func.sum(OrderItem.line_total).desc())
            .limit(5)
        )
    ).all()

    top_moving_skus = [
        TopMovingSKU(
            inventory_item_id=row.inventory_item_id,
            name=row.matched_name,
            qty_sold=round(float(row.qty_sold or 0), 2),
            revenue=round(float(row.revenue or 0), 2),
        )
        for row in top_sku_rows
    ]

    # Auto-match rate: % of order items with high confidence or not corrected
    total_items = (await db.execute(select(func.count(OrderItem.id)))).scalar_one()
    auto_matched_items = (
        await db.execute(
            select(func.count(OrderItem.id)).where(
                OrderItem.inventory_item_id.is_not(None),
                OrderItem.was_corrected.is_(False),
            )
        )
    ).scalar_one()
    auto_match_rate = (
        round((auto_matched_items / total_items) * 100.0, 1) if total_items > 0 else 100.0
    )

    total_aliases_count = (
        await db.execute(select(func.count(MerchantAlias.id)))
    ).scalar_one()

    total_udhaar_outstanding = (
        await db.execute(select(func.coalesce(func.sum(Customer.current_balance), 0.0)))
    ).scalar_one()

    return DashboardInsightsResponse(
        today_revenue=today_revenue,
        payment_split=PaymentSplit(
            cash=round(cash_total, 2),
            upi=round(upi_total, 2),
            udhaar=round(udhaar_total, 2),
        ),
        pending_reviews_count=pending_reviews_count,
        low_stock_count=len(low_stock_models),
        low_stock_items=[_to_inventory_read(i) for i in low_stock_models],
        top_moving_skus=top_moving_skus,
        auto_match_rate=auto_match_rate,
        total_aliases_count=total_aliases_count,
        total_udhaar_outstanding=round(float(total_udhaar_outstanding or 0.0), 2),
    )


@router.post("/seed", response_model=SeedResponse)
async def seed_database(db: AsyncSession = Depends(get_db)) -> SeedResponse:
    """Populate realistic Indian kirana store data if empty."""
    existing_inv = (await db.execute(select(func.count(InventoryItem.id)))).scalar_one()
    if existing_inv > 0:
        inv_count = existing_inv
        alias_count = (await db.execute(select(func.count(MerchantAlias.id)))).scalar_one()
        cust_count = (await db.execute(select(func.count(Customer.id)))).scalar_one()
        ord_count = (await db.execute(select(func.count(Order.id)))).scalar_one()
        return SeedResponse(
            message="Database already seeded.",
            inventory_count=inv_count,
            aliases_count=alias_count,
            customers_count=cust_count,
            orders_count=ord_count,
        )

    db.add(
        MerchantProfile(
            shop_name="Shree Ganesh Kirana & General Store",
            owner_name="Ramesh Gupta",
            upi_id="ramesh.kirana@okicici",
            gstin="27AABCU9603R1ZM",
        )
    )

    inventory_data = [
        ("SKU-ATTA-5K", "Aashirvaad Shudh Chakki Atta 5kg", "Staples", "pkt", 245.0, 18.0, 5.0),
        ("SKU-CHINI-1K", "Uttam Sulphur-Free Sugar (Chini) 1kg", "Staples", "kg", 48.0, 42.0, 10.0),
        ("SKU-RICE-5K", "India Gate Basmati Rice 5kg", "Staples", "pkt", 460.0, 12.0, 4.0),
        ("SKU-OIL-1L", "Fortune Sunlite Refined Sunflower Oil 1L", "Cooking", "pkt", 142.0, 24.0, 6.0),
        ("SKU-DAL-1K", "Tata Sampann Toor Dal 1kg", "Staples", "kg", 168.0, 3.0, 5.0),
        ("SKU-BUTTER-100G", "Amul Pasteurised Butter 100g", "Dairy", "pkt", 58.0, 15.0, 5.0),
        ("SKU-MILK-500ML", "Amul Taaza Toned Milk 500ml", "Dairy", "pkt", 27.0, 30.0, 8.0),
        ("SKU-MAGGI-70G", "Maggi 2-Minute Masala Noodles 70g", "Snacks", "pkt", 14.0, 60.0, 12.0),
        ("SKU-TEA-250G", "Tata Tea Gold 250g", "Beverages", "pkt", 145.0, 4.0, 5.0),
        ("SKU-GOLD-10", "Gold Flake Kings (Choti Gold) 10s", "Tobacco", "pkt", 110.0, 20.0, 5.0),
        ("SKU-PARLE-80G", "Parle-G Original Gluco Biscuits 80g", "Snacks", "pkt", 10.0, 85.0, 15.0),
        ("SKU-SURF-1K", "Surf Excel Easy Wash 1kg", "Household", "pkt", 132.0, 14.0, 4.0),
    ]

    inv_items: list[InventoryItem] = []
    for sku, name, cat, unit, price, qty, thresh in inventory_data:
        item = InventoryItem(
            sku=sku,
            canonical_name=name,
            category=cat,
            unit=unit,
            unit_price=price,
            stock_qty=qty,
            low_stock_threshold=thresh,
        )
        db.add(item)
        inv_items.append(item)
    await db.flush()

    inv_map = {item.sku: item for item in inv_items}

    aliases_data = [
        ("ashirwad 5kg", inv_map["SKU-ATTA-5K"].id, 0.96, 14),
        ("atta 5kg", inv_map["SKU-ATTA-5K"].id, 0.92, 9),
        ("chini", inv_map["SKU-CHINI-1K"].id, 0.95, 22),
        ("chawal 5kg", inv_map["SKU-RICE-5K"].id, 0.88, 6),
        ("fortune tel", inv_map["SKU-OIL-1L"].id, 0.91, 11),
        ("toor dal", inv_map["SKU-DAL-1K"].id, 0.90, 8),
        ("amul butter", inv_map["SKU-BUTTER-100G"].id, 0.94, 15),
        ("500ml doodh", inv_map["SKU-MILK-500ML"].id, 0.97, 31),
        ("maggi", inv_map["SKU-MAGGI-70G"].id, 0.98, 40),
        ("choti gold", inv_map["SKU-GOLD-10"].id, 0.95, 19),
        ("parle g", inv_map["SKU-PARLE-80G"].id, 0.96, 25),
    ]
    for raw_alias, inv_id, conf, count in aliases_data:
        db.add(
            MerchantAlias(
                raw_alias=raw_alias,
                inventory_item_id=inv_id,
                confidence_score=conf,
                usage_count=count,
            )
        )

    customers_data = [
        ("Suresh Sharma", "9820112233", 1240.0, 5000.0),
        ("Anita Verma", "9819445566", 480.0, 3000.0),
        ("Rajesh Tiwari", "9769887766", 2150.0, 5000.0),
        ("Meena Patel", "9821334455", 0.0, 4000.0),
    ]
    cust_objs: list[Customer] = []
    for name, phone, bal, limit in customers_data:
        c = Customer(name=name, phone=phone, current_balance=bal, credit_limit=limit)
        db.add(c)
        cust_objs.append(c)
    await db.flush()

    # Sample confirmed orders
    o1 = Order(
        order_number="ORD-20261213-A101",
        customer_id=cust_objs[0].id,
        source_type="text_paste",
        raw_input_ref="2kg chini, 1 amul butter 100g, 5 maggi",
        status="confirmed",
        payment_mode="udhaar",
        total_amount=224.0,
    )
    o1.items = [
        OrderItem(
            raw_text="2kg chini",
            inventory_item_id=inv_map["SKU-CHINI-1K"].id,
            matched_name=inv_map["SKU-CHINI-1K"].canonical_name,
            quantity=2,
            unit="kg",
            unit_price=48.0,
            line_total=96.0,
            confidence="high",
            was_corrected=False,
        ),
        OrderItem(
            raw_text="1 amul butter 100g",
            inventory_item_id=inv_map["SKU-BUTTER-100G"].id,
            matched_name=inv_map["SKU-BUTTER-100G"].canonical_name,
            quantity=1,
            unit="pkt",
            unit_price=58.0,
            line_total=58.0,
            confidence="high",
            was_corrected=False,
        ),
        OrderItem(
            raw_text="5 maggi",
            inventory_item_id=inv_map["SKU-MAGGI-70G"].id,
            matched_name=inv_map["SKU-MAGGI-70G"].canonical_name,
            quantity=5,
            unit="pkt",
            unit_price=14.0,
            line_total=70.0,
            confidence="high",
            was_corrected=False,
        ),
    ]
    db.add(o1)

    o2 = Order(
        order_number="ORD-20261213-B202",
        customer_id=None,
        source_type="manual",
        raw_input_ref="1 ashirwad 5kg, 2 500ml doodh",
        status="confirmed",
        payment_mode="upi",
        total_amount=299.0,
    )
    o2.items = [
        OrderItem(
            raw_text="1 ashirwad 5kg",
            inventory_item_id=inv_map["SKU-ATTA-5K"].id,
            matched_name=inv_map["SKU-ATTA-5K"].canonical_name,
            quantity=1,
            unit="pkt",
            unit_price=245.0,
            line_total=245.0,
            confidence="high",
            was_corrected=False,
        ),
        OrderItem(
            raw_text="2 500ml doodh",
            inventory_item_id=inv_map["SKU-MILK-500ML"].id,
            matched_name=inv_map["SKU-MILK-500ML"].canonical_name,
            quantity=2,
            unit="pkt",
            unit_price=27.0,
            line_total=54.0,
            confidence="high",
            was_corrected=False,
        ),
    ]
    db.add(o2)
    await db.flush()

    db.add(
        LedgerTransaction(
            customer_id=cust_objs[0].id,
            order_id=o1.id,
            type="debit_order",
            amount=224.0,
            note=f"Order {o1.order_number}",
        )
    )

    await db.commit()

    return SeedResponse(
        message="Seeded VyapaarAI kirana database successfully.",
        inventory_count=len(inv_items),
        aliases_count=len(aliases_data),
        customers_count=len(cust_objs),
        orders_count=2,
    )

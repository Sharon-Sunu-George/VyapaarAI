from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import InventoryItem, MerchantAlias
from app.schemas import InventoryItemCreate, InventoryItemRead, InventoryItemUpdate

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


def _to_inventory_read(item: InventoryItem) -> InventoryItemRead:
    return InventoryItemRead(
        id=item.id,
        sku=item.sku,
        canonical_name=item.canonical_name,
        category=item.category,
        unit=item.unit,
        unit_price=item.unit_price,
        stock_qty=item.stock_qty,
        low_stock_threshold=item.low_stock_threshold,
        expiry_date=item.expiry_date,
        brand=item.brand,
        subcategory=item.subcategory,
        pack_sizes=item.pack_sizes,
        search_keywords=item.search_keywords,
        updated_at=item.updated_at,
        is_low_stock=item.stock_qty <= item.low_stock_threshold,
    )


@router.get("", response_model=list[InventoryItemRead])
async def list_inventory(
    search: Optional[str] = Query(default=None),
    low_stock_only: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
) -> list[InventoryItemRead]:
    stmt = select(InventoryItem).order_by(InventoryItem.canonical_name.asc())
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                InventoryItem.canonical_name.ilike(term),
                InventoryItem.sku.ilike(term),
                InventoryItem.category.ilike(term),
                InventoryItem.subcategory.ilike(term),
                InventoryItem.brand.ilike(term),
                InventoryItem.search_keywords.ilike(term),
                select(MerchantAlias.id)
                .where(
                    MerchantAlias.inventory_item_id == InventoryItem.id,
                    MerchantAlias.raw_alias.ilike(term),
                )
                .exists(),
            )
        )
    if low_stock_only:
        stmt = stmt.where(InventoryItem.stock_qty <= InventoryItem.low_stock_threshold)

    items = (await db.execute(stmt)).scalars().all()
    return [_to_inventory_read(i) for i in items]


@router.post("", response_model=InventoryItemRead)
async def create_inventory_item(
    payload: InventoryItemCreate, db: AsyncSession = Depends(get_db)
) -> InventoryItemRead:
    existing = (
        await db.execute(select(InventoryItem).where(InventoryItem.sku == payload.sku))
    ).scalars().first()
    if existing:
        raise HTTPException(status_code=409, detail="SKU already exists.")

    item = InventoryItem(**payload.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return _to_inventory_read(item)


@router.patch("/{item_id}", response_model=InventoryItemRead)
async def update_inventory_item(
    item_id: int, payload: InventoryItemUpdate, db: AsyncSession = Depends(get_db)
) -> InventoryItemRead:
    item = (
        await db.execute(select(InventoryItem).where(InventoryItem.id == item_id))
    ).scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)

    await db.commit()
    await db.refresh(item)
    return _to_inventory_read(item)


@router.delete("/{item_id}")
async def delete_inventory_item(
    item_id: int, db: AsyncSession = Depends(get_db)
) -> dict:
    item = (
        await db.execute(select(InventoryItem).where(InventoryItem.id == item_id))
    ).scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    await db.delete(item)
    await db.commit()
    return {"deleted": True, "id": item_id}

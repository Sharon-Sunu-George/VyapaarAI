from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import InventoryItem, MerchantAlias
from app.schemas import MerchantAliasRead
from app.services.memory import learn_alias

router = APIRouter(prefix="/api/aliases", tags=["aliases"])


@router.get("", response_model=list[MerchantAliasRead])
async def list_aliases(db: AsyncSession = Depends(get_db)) -> list[MerchantAliasRead]:
    stmt = (
        select(MerchantAlias)
        .options(selectinload(MerchantAlias.inventory_item))
        .order_by(MerchantAlias.usage_count.desc(), MerchantAlias.last_used_at.desc())
    )
    aliases = (await db.execute(stmt)).scalars().all()
    return [
        MerchantAliasRead(
            id=a.id,
            raw_alias=a.raw_alias,
            inventory_item_id=a.inventory_item_id,
            canonical_name=a.inventory_item.canonical_name if a.inventory_item else "",
            confidence_score=a.confidence_score,
            usage_count=a.usage_count,
            last_used_at=a.last_used_at,
        )
        for a in aliases
    ]


class AliasCreateRequest(BaseModel):
    raw_alias: str = Field(min_length=1)
    inventory_item_id: int


@router.post("", response_model=MerchantAliasRead)
async def create_alias(
    payload: AliasCreateRequest, db: AsyncSession = Depends(get_db)
) -> MerchantAliasRead:
    inv = (
        await db.execute(
            select(InventoryItem).where(InventoryItem.id == payload.inventory_item_id)
        )
    ).scalars().first()
    if not inv:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    normalized = payload.raw_alias.strip().lower()
    if not normalized:
        raise HTTPException(status_code=422, detail="Alias cannot be empty.")

    await learn_alias(db, normalized, inv.id)
    await db.commit()
    alias = (
        await db.execute(
            select(MerchantAlias).where(MerchantAlias.raw_alias == normalized)
        )
    ).scalars().first()
    if not alias:
        raise HTTPException(status_code=500, detail="Failed to save alias.")
    return MerchantAliasRead(
        id=alias.id,
        raw_alias=alias.raw_alias,
        inventory_item_id=alias.inventory_item_id,
        canonical_name=inv.canonical_name,
        confidence_score=alias.confidence_score,
        usage_count=alias.usage_count,
        last_used_at=alias.last_used_at,
    )


@router.delete("/{alias_id}")
async def delete_alias(alias_id: int, db: AsyncSession = Depends(get_db)) -> dict:
    alias = (
        await db.execute(select(MerchantAlias).where(MerchantAlias.id == alias_id))
    ).scalars().first()
    if not alias:
        raise HTTPException(status_code=404, detail="Alias not found.")

    await db.delete(alias)
    await db.commit()
    return {"deleted": True, "id": alias_id}

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import MerchantAlias
from app.schemas import MerchantAliasRead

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

import re
from datetime import datetime, timezone
from typing import Optional

from rapidfuzz import fuzz, process
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models import InventoryItem, MerchantAlias


def normalize_term(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip().lower())


def _confidence_band(score: float) -> str:
    if score >= 0.85:
        return "high"
    if score >= 0.60:
        return "medium"
    return "low"


async def match_item_with_memory(
    db: AsyncSession, raw_name: str
) -> dict:
    norm = normalize_term(raw_name)
    aliases = (await db.scalars(select(MerchantAlias))).all()
    inventory = (await db.scalars(select(InventoryItem))).all()

    inv_by_id = {item.id: item for item in inventory}
    alias_by_term = {normalize_term(a.raw_text): a for a in aliases}

    # 1. Exact alias match
    if norm in alias_by_term:
        alias = alias_by_term[norm]
        inv = inv_by_id.get(alias.inventory_item_id)
        if inv:
            return {
                "inventory_item_id": inv.id,
                "resolved_name": inv.name,
                "unit_price": inv.unit_price,
                "confidence": "high",
                "confidence_score": 1.0,
                "matched_via_memory": True,
            }

    # 2. Fuzzy alias match
    if alias_by_term:
        best_alias = process.extractOne(
            norm, list(alias_by_term.keys()), scorer=fuzz.WRatio
        )
        if best_alias and best_alias[1] >= 75:
            score = round(best_alias[1] / 100.0, 2)
            alias = alias_by_term[best_alias[0]]
            inv = inv_by_id.get(alias.inventory_item_id)
            if inv:
                return {
                    "inventory_item_id": inv.id,
                    "resolved_name": inv.name,
                    "unit_price": inv.unit_price,
                    "confidence": _confidence_band(score),
                    "confidence_score": score,
                    "matched_via_memory": True,
                }

    # 3. Fuzzy inventory catalog match
    inv_by_name = {normalize_term(item.name): item for item in inventory}
    if inv_by_name:
        best_inv = process.extractOne(
            norm, list(inv_by_name.keys()), scorer=fuzz.WRatio
        )
        if best_inv and best_inv[1] >= 60:
            score = round(best_inv[1] / 100.0, 2)
            inv = inv_by_name[best_inv[0]]
            return {
                "inventory_item_id": inv.id,
                "resolved_name": inv.name,
                "unit_price": inv.unit_price,
                "confidence": _confidence_band(score),
                "confidence_score": score,
                "matched_via_memory": False,
            }

    return {
        "inventory_item_id": None,
        "resolved_name": raw_name.strip().title(),
        "unit_price": 0.0,
        "confidence": "low",
        "confidence_score": 0.4,
        "matched_via_memory": False,
    }


async def upsert_merchant_alias(
    db: AsyncSession, raw_text: str, inventory_item_id: Optional[int]
) -> Optional[str]:
    if not inventory_item_id:
        return None
    norm = normalize_term(raw_text)
    if not norm:
        return None

    existing = await db.scalar(
        select(MerchantAlias).where(MerchantAlias.raw_text == norm)
    )
    if existing:
        existing.inventory_item_id = inventory_item_id
        existing.usage_count += 1
        existing.updated_at = datetime.now(timezone.utc)
        return norm

    db.add(
        MerchantAlias(
            raw_text=norm,
            inventory_item_id=inventory_item_id,
            usage_count=1,
        )
    )
    return norm

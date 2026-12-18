from datetime import datetime, timezone
from typing import Optional

from rapidfuzz import fuzz, process
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import InventoryItem, MerchantAlias


def _score_to_confidence(score: float) -> str:
    if score >= 0.85:
        return "high"
    if score >= 0.60:
        return "medium"
    return "low"


async def resolve_item_with_memory(
    db: AsyncSession,
    raw_name: str,
    raw_text: str,
    qty: float,
    unit: str,
) -> dict:
    """Match a parsed item against MerchantAlias and InventoryItem using exact + fuzzy matching."""
    query_term = raw_name.strip().lower()
    full_term = raw_text.strip().lower()

    # 1. Exact match on MerchantAlias
    alias_stmt = select(MerchantAlias).where(
        MerchantAlias.raw_alias.in_([query_term, full_term])
    )
    alias_res = await db.execute(alias_stmt)
    exact_alias: Optional[MerchantAlias] = alias_res.scalars().first()

    if exact_alias:
        inv_res = await db.execute(
            select(InventoryItem).where(InventoryItem.id == exact_alias.inventory_item_id)
        )
        inv = inv_res.scalars().first()
        if inv:
            conf = _score_to_confidence(max(exact_alias.confidence_score, 0.92))
            return {
                "inventory_item_id": inv.id,
                "matched_name": inv.canonical_name,
                "unit": inv.unit or unit,
                "unit_price": inv.unit_price,
                "line_total": round(inv.unit_price * qty, 2),
                "confidence": conf,
            }

    # 2. Load all aliases and inventory items for fuzzy matching
    all_aliases = (await db.execute(select(MerchantAlias))).scalars().all()
    all_inventory = (await db.execute(select(InventoryItem))).scalars().all()
    inv_by_id = {item.id: item for item in all_inventory}

    best_score = 0.0
    best_inv: Optional[InventoryItem] = None

    if all_aliases:
        alias_choices = {a.raw_alias: a for a in all_aliases}
        match = process.extractOne(
            query_term, list(alias_choices.keys()), scorer=fuzz.WRatio
        )
        if match:
            matched_key, score_pct, _ = match
            score = score_pct / 100.0
            if score > best_score:
                alias_obj = alias_choices[matched_key]
                best_score = score
                best_inv = inv_by_id.get(alias_obj.inventory_item_id)

    if all_inventory:
        inv_choices = {item.canonical_name.lower(): item for item in all_inventory}
        match = process.extractOne(
            query_term, list(inv_choices.keys()), scorer=fuzz.WRatio
        )
        if match:
            matched_key, score_pct, _ = match
            score = score_pct / 100.0
            if score > best_score:
                best_score = score
                best_inv = inv_choices[matched_key]

    if best_inv and best_score >= 0.55:
        return {
            "inventory_item_id": best_inv.id,
            "matched_name": best_inv.canonical_name,
            "unit": best_inv.unit or unit,
            "unit_price": best_inv.unit_price,
            "line_total": round(best_inv.unit_price * qty, 2),
            "confidence": _score_to_confidence(best_score),
        }

    return {
        "inventory_item_id": None,
        "matched_name": raw_name or raw_text,
        "unit": unit,
        "unit_price": 0.0,
        "line_total": 0.0,
        "confidence": "low",
    }


async def learn_alias(
    db: AsyncSession,
    raw_text: str,
    inventory_item_id: int,
) -> bool:
    """Upsert a learned alias mapping raw_text -> inventory_item_id."""
    normalized = raw_text.strip().lower()
    if not normalized:
        return False

    res = await db.execute(
        select(MerchantAlias).where(MerchantAlias.raw_alias == normalized)
    )
    existing = res.scalars().first()
    now = datetime.now(timezone.utc)

    if existing:
        existing.inventory_item_id = inventory_item_id
        existing.usage_count += 1
        existing.confidence_score = min(0.99, round(existing.confidence_score + 0.03, 2))
        existing.last_used_at = now
    else:
        db.add(
            MerchantAlias(
                raw_alias=normalized,
                inventory_item_id=inventory_item_id,
                confidence_score=0.90,
                usage_count=1,
                last_used_at=now,
            )
        )
        await db.flush()
    return True

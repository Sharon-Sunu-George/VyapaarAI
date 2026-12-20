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


def _find_in_stock_alternatives(
    query_term: str,
    target_inv: Optional[InventoryItem],
    all_inventory: list[InventoryItem],
    exclude_id: Optional[int] = None,
    limit: int = 3,
) -> list[InventoryItem]:
    """Find similar in-stock products (preferring same subcategory/category, different brands)."""
    in_stock = [
        item
        for item in all_inventory
        if item.stock_qty > 0 and item.id != exclude_id
    ]
    if not in_stock:
        return []

    scored: list[tuple[float, InventoryItem]] = []
    target_name = target_inv.canonical_name.lower() if target_inv else query_term
    target_cat = (target_inv.category or "").lower() if target_inv else ""
    target_sub = (target_inv.subcategory or "").lower() if target_inv else ""

    for item in in_stock:
        cat_match = target_cat and (item.category or "").lower() == target_cat
        sub_match = target_sub and (item.subcategory or "").lower() == target_sub
        name_score = fuzz.WRatio(target_name, item.canonical_name.lower()) / 100.0
        kw_score = (
            fuzz.partial_ratio(query_term, (item.search_keywords or "").lower()) / 100.0
            if item.search_keywords
            else 0.0
        )
        score = max(name_score, kw_score)
        if sub_match:
            score += 0.25
        elif cat_match:
            score += 0.12
        # Only include reasonably related items
        if sub_match or (cat_match and score >= 0.45) or score >= 0.60:
            scored.append((score, item))

    scored.sort(key=lambda pair: (-pair[0], -pair[1].stock_qty))
    return [item for _, item in scored[:limit]]


def _build_resolved_payload(
    inv: InventoryItem,
    qty: float,
    unit: str,
    confidence: str,
    adjusted_qty: Optional[float] = None,
) -> dict:
    final_qty = adjusted_qty if adjusted_qty is not None else qty
    if inv.stock_qty > 0 and final_qty > inv.stock_qty:
        final_qty = inv.stock_qty
    return {
        "inventory_item_id": inv.id,
        "matched_name": inv.canonical_name,
        "unit": inv.unit or unit,
        "unit_price": inv.unit_price,
        "quantity": final_qty,
        "line_total": round(inv.unit_price * final_qty, 2),
        "confidence": confidence,
    }


def _unavailable_payload(raw_name: str, raw_text: str, qty: float, unit: str) -> dict:
    label = (raw_name or raw_text or "Item").strip()
    if not label.lower().endswith("(not available)"):
        label = f"{label} (Not available)"
    return {
        "inventory_item_id": None,
        "matched_name": label,
        "unit": unit,
        "unit_price": 0.0,
        "quantity": qty,
        "line_total": 0.0,
        "confidence": "low",
    }


async def resolve_item_with_memory(
    db: AsyncSession,
    raw_name: str,
    raw_text: str,
    qty: float,
    unit: str,
) -> dict:
    """Match a parsed item against MerchantAlias and InventoryItem using exact + fuzzy matching.

    - If the best match is in stock, return it (capping quantity to available stock).
    - If out of stock, substitute with the closest in-stock similar product (different brand/pack).
    - If nothing is available, mark as "(Not available)" with inventory_item_id=None.
    """
    query_term = raw_name.strip().lower()
    full_term = raw_text.strip().lower()

    # Load inventory once for fallback/substitution checks
    all_inventory = (await db.execute(select(InventoryItem))).scalars().all()
    inv_by_id = {item.id: item for item in all_inventory}

    # 1. Exact match on MerchantAlias
    alias_stmt = select(MerchantAlias).where(
        MerchantAlias.raw_alias.in_([query_term, full_term])
    )
    alias_res = await db.execute(alias_stmt)
    exact_alias: Optional[MerchantAlias] = alias_res.scalars().first()

    best_score = 0.0
    best_inv: Optional[InventoryItem] = None

    if exact_alias:
        inv = inv_by_id.get(exact_alias.inventory_item_id)
        if inv:
            best_inv = inv
            best_score = max(exact_alias.confidence_score, 0.92)

    # 2. Fuzzy match on aliases and inventory items if no exact alias match
    if best_inv is None:
        all_aliases = (await db.execute(select(MerchantAlias))).scalars().all()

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
        if best_inv.stock_qty > 0:
            return _build_resolved_payload(
                best_inv, qty, unit, _score_to_confidence(best_score)
            )
        # Out of stock: try similar in-stock products (different brands/pack sizes)
        alternatives = _find_in_stock_alternatives(
            query_term=query_term,
            target_inv=best_inv,
            all_inventory=all_inventory,
            exclude_id=best_inv.id,
        )
        if alternatives:
            sub = alternatives[0]
            return _build_resolved_payload(sub, qty, unit, "medium")
        return _unavailable_payload(best_inv.canonical_name, raw_text, qty, unit)

    return _unavailable_payload(raw_name, raw_text, qty, unit)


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

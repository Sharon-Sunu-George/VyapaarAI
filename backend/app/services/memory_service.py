import re
from datetime import datetime, timezone
from typing import Optional

from rapidfuzz import fuzz, process
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ProductAlias
from app.schemas import ExtractionResult


def normalize_term(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip().lower())


def apply_merchant_memory(db: Session, extraction: ExtractionResult) -> ExtractionResult:
    aliases = db.scalars(select(ProductAlias)).all()
    if not aliases:
        return extraction

    alias_by_term = {alias.alias_term: alias for alias in aliases}
    alias_terms = list(alias_by_term)
    resolved_items = []

    for item in extraction.items:
        candidates = [item.raw_term, item.product_name]
        match = None
        matched_term = None

        for candidate in candidates:
            normalized = normalize_term(candidate)
            if normalized in alias_by_term:
                match = alias_by_term[normalized]
                matched_term = candidate
                break

        if match is None:
            fuzzy_matches = []
            for candidate in candidates:
                result = process.extractOne(
                    normalize_term(candidate),
                    alias_terms,
                    scorer=fuzz.WRatio,
                    score_cutoff=88,
                )
                if result is not None:
                    alias_term, score, _ = result
                    fuzzy_matches.append((score, alias_term, candidate))
            if fuzzy_matches:
                _, alias_term, matched_term = max(fuzzy_matches)
                match = alias_by_term[alias_term]

        if match is None:
            resolved_items.append(item)
            continue

        resolved_items.append(
            item.model_copy(
                update={
                    "product_name": match.canonical_name,
                    "status": "clear",
                    "resolved_via_memory": True,
                    "memory_note": (
                        f'Merchant memory: "{matched_term}" -> '
                        f'"{match.canonical_name}"'
                    ),
                }
            )
        )

    return extraction.model_copy(update={"items": resolved_items})


def learn_product_alias(
    db: Session, raw_term: Optional[str], product_name: str
) -> None:
    if raw_term is None:
        return

    alias_term = normalize_term(raw_term)
    canonical_name = product_name.strip()
    if not alias_term or alias_term == normalize_term(canonical_name):
        return

    alias = db.scalar(
        select(ProductAlias).where(ProductAlias.alias_term == alias_term)
    )
    if alias is None:
        db.add(
            ProductAlias(
                alias_term=alias_term,
                canonical_name=canonical_name,
                usage_count=1,
            )
        )
        return

    alias.canonical_name = canonical_name
    alias.usage_count += 1
    alias.updated_at = datetime.now(timezone.utc)

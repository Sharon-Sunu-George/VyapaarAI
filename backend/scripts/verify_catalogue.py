"""Verify the seeded catalogue in the live database.

Checks row counts, category breakdown, duplicate SKUs/names and runs the same
search predicate the API uses (name, sku, category, subcategory, brand, keywords
and aliases) for common names, regional names and misspellings.
"""

import asyncio
import sys

from sqlalchemy import func, or_, select

sys.path.insert(0, ".")

from app.database import AsyncSessionLocal  # noqa: E402
from app.models import InventoryItem, MerchantAlias  # noqa: E402

SEARCH_TERMS = [
    "togari bele",        # Kannada: toor dal
    "arhar dal",          # Hindi
    "thuvaram paruppu",   # Tamil
    "avalakki",           # Kannada: poha
    "sooji",              # semolina
    "bendekai",           # Kannada: okra
    "badanekai",          # Kannada: brinjal
    "kothambari soppu",   # Kannada: coriander leaves
    "sambar onion",
    "haldi",              # turmeric
    "maggi",
    "aashirvaad",         # brand
    "surf excel",         # brand
    "whisper",            # brand
    "lady finger",
    "hari mirch",         # Hindi: green chilli
    "shenga",             # Kannada: groundnut/peanut
    "mosaru",             # Kannada: curd
    "tuppa",              # misspelling of thuppa (ghee)
    "toor daal",          # spelling variation
    "brinjal",            # English
]


async def main() -> None:
    async with AsyncSessionLocal() as db:
        total = (await db.execute(select(func.count(InventoryItem.id)))).scalar()
        aliases = (await db.execute(select(func.count(MerchantAlias.id)))).scalar()
        kirana = (
            await db.execute(
                select(func.count(InventoryItem.id)).where(
                    InventoryItem.sku.like("KIR-%")
                )
            )
        ).scalar()
        print(f"inventory_items: {total} rows ({kirana} seeded by the catalogue)")
        print(f"merchant_aliases: {aliases} rows")

        dup_skus = (
            await db.execute(
                select(InventoryItem.sku, func.count())
                .group_by(InventoryItem.sku)
                .having(func.count() > 1)
            )
        ).all()
        dup_names = (
            await db.execute(
                select(InventoryItem.canonical_name, func.count())
                .group_by(InventoryItem.canonical_name)
                .having(func.count() > 1)
            )
        ).all()
        print(f"duplicate SKUs: {len(dup_skus)}  duplicate names: {len(dup_names)}")

        rows = (
            await db.execute(
                select(InventoryItem.category, func.count())
                .group_by(InventoryItem.category)
                .order_by(func.count().desc())
            )
        ).all()
        print("\nrows per category in database:")
        for category, count in rows:
            print(f"  {category:<22} {count}")

        print("\nsearch results (name / sku / category / subcategory / brand / keywords / alias):")
        for term in SEARCH_TERMS:
            like = f"%{term}%"
            stmt = (
                select(InventoryItem.canonical_name, InventoryItem.unit_price,
                       InventoryItem.unit)
                .where(
                    or_(
                        InventoryItem.canonical_name.ilike(like),
                        InventoryItem.sku.ilike(like),
                        InventoryItem.category.ilike(like),
                        InventoryItem.subcategory.ilike(like),
                        InventoryItem.brand.ilike(like),
                        InventoryItem.search_keywords.ilike(like),
                        select(MerchantAlias.id)
                        .where(
                            MerchantAlias.inventory_item_id == InventoryItem.id,
                            MerchantAlias.raw_alias.ilike(like),
                        )
                        .exists(),
                    )
                )
                .order_by(InventoryItem.canonical_name)
                .limit(3)
            )
            hits = (await db.execute(stmt)).all()
            found = ", ".join(f"{n} (Rs {p:g}/{u})" for n, p, u in hits) or "NO MATCH"
            print(f"  {term:<20} -> {found}")


asyncio.run(main())

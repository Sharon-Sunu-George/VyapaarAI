"""Seed the kirana catalogue into the configured database (Neon PostgreSQL).

Idempotent by design:
  * products are upserted on their deterministic ``KIR-*`` SKU;
  * aliases are upserted on ``raw_alias`` (unique column) and never stolen from
    another product, so merchant-learned aliases are preserved;
  * nothing is ever deleted or truncated, and existing rows keep their stock
    and price when they are adopted by a catalogue entry.

Usage (from the backend directory):
    python -m seed.seed_catalogue              # insert + update
    python -m seed.seed_catalogue --dry-run    # report only, no writes
    python -m seed.seed_catalogue --insert-only  # never touch existing rows

Prices in the catalogue are indicative Indian retail prices (2024-25) used as
defaults; they are not verified live prices.
"""

import argparse
import asyncio
from collections import Counter, defaultdict

from sqlalchemy import select

from app.database import AsyncSessionLocal
from app.models import InventoryItem, MerchantAlias
from seed.catalogue import CatalogueEntry, load_catalogue
from seed.catalogue.base import normalize

# Commit every N products so a dropped connection cannot lose a whole run.
BATCH_SIZE = 25


def _print_report(title: str, counts: dict[str, int]) -> None:
    print(f"\n{title}")
    width = max(len(k) for k in counts) if counts else 10
    for key in sorted(counts):
        print(f"  {key.ljust(width)}  {counts[key]}")


async def seed(dry_run: bool = False, insert_only: bool = False) -> dict[str, int]:
    entries = load_catalogue()

    stats: dict[str, int] = defaultdict(int)
    per_category: Counter[str] = Counter()
    per_subcategory: Counter[str] = Counter()
    alias_conflicts: list[str] = []

    async with AsyncSessionLocal() as db:
        existing_items = (await db.execute(select(InventoryItem))).scalars().all()
        by_sku = {item.sku: item for item in existing_items}
        by_name = {normalize(item.canonical_name): item for item in existing_items}

        existing_aliases = (await db.execute(select(MerchantAlias))).scalars().all()
        alias_map = {alias.raw_alias: alias.inventory_item_id for alias in existing_aliases}

        processed = 0
        for entry in entries:
            product = entry.product
            per_category[entry.category] += 1
            per_subcategory[f"{entry.category} / {product.subcategory}"] += 1

            item = by_sku.get(entry.sku)
            adopted = False
            if item is not None:
                stats["products_matched_by_sku"] += 1
            else:
                # Reuse a pre-existing row for the same product instead of
                # creating a duplicate (e.g. rows created by the merchant).
                lookup = normalize(product.existing_name or product.name)
                item = by_name.get(lookup)
                if item is not None:
                    adopted = True
                    stats["products_adopted"] += 1

            if item is None:
                stats["products_inserted"] += 1
                if not dry_run:
                    item = InventoryItem(
                        sku=entry.sku,
                        canonical_name=product.name,
                        category=entry.category,
                        subcategory=product.subcategory,
                        brand=product.brand or None,
                        unit=product.unit,
                        unit_price=product.price,
                        stock_qty=product.stock,
                        low_stock_threshold=product.low_stock,
                        pack_sizes=product.pack_sizes or None,
                        search_keywords=", ".join(product.keywords) or None,
                    )
                    db.add(item)
                    by_sku[entry.sku] = item
                    by_name[normalize(product.name)] = item
            elif insert_only:
                stats["products_left_untouched"] += 1
            else:
                stats["products_updated"] += 1
                if not dry_run:
                    # Catalogue metadata is authoritative. An adopted row keeps
                    # its own name, unit, price and stock so merchant data and
                    # history survive the seed.
                    if not adopted:
                        item.canonical_name = product.name
                        item.unit = product.unit
                    item.category = entry.category
                    item.subcategory = product.subcategory
                    item.brand = product.brand or item.brand
                    item.pack_sizes = product.pack_sizes or item.pack_sizes
                    item.search_keywords = (
                        ", ".join(product.keywords) or item.search_keywords
                    )
                    if not item.unit_price:
                        item.unit_price = product.price
                    if not item.stock_qty:
                        item.stock_qty = product.stock

            if dry_run:
                for alias in product.aliases:
                    key = normalize(alias)
                    stats["aliases_total"] += 1
                    if key in alias_map:
                        stats["aliases_unchanged"] += 1
                continue

            await db.flush()  # item.id is needed for rows created above

            for alias in product.aliases:
                key = normalize(alias)
                if not key:
                    continue
                if key in alias_map:
                    if alias_map[key] == item.id:
                        stats["aliases_unchanged"] += 1
                    else:
                        stats["aliases_skipped_conflict"] += 1
                        alias_conflicts.append(alias)
                    continue

                db.add(
                    MerchantAlias(
                        raw_alias=key,
                        inventory_item_id=item.id,
                        confidence_score=0.90,
                        usage_count=1,
                    )
                )
                alias_map[key] = item.id
                stats["aliases_inserted"] += 1

            # Neon drops long-idle connections, so commit in small batches.
            # Upserts make every batch safe to repeat.
            processed += 1
            if processed % BATCH_SIZE == 0:
                await db.commit()
                print(f"  ... {processed}/{len(entries)} products processed", flush=True)


        if dry_run:
            await db.rollback()
        else:
            await db.commit()

    _print_report("Catalogue", {
        "products in catalogue": len(entries),
        **{k.replace("_", " "): v for k, v in stats.items() if k.startswith("products")},
    })
    _print_report("Aliases", {
        **{k.replace("_", " "): v for k, v in stats.items() if k.startswith("aliases")},
    })
    _print_report("Products per category", dict(per_category))
    _print_report("Products per subcategory", dict(per_subcategory))
    if alias_conflicts:
        _print_report(
            "Aliases already owned by another product (skipped)",
            dict(Counter(alias_conflicts)),
        )
    print("\nDry run: no changes written." if dry_run else "\nSeed complete.")

    return dict(stats)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="report without writing")
    parser.add_argument(
        "--insert-only",
        action="store_true",
        help="insert missing products, never modify existing rows",
    )
    args = parser.parse_args()
    asyncio.run(seed(dry_run=args.dry_run, insert_only=args.insert_only))


if __name__ == "__main__":
    main()

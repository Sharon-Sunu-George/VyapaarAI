"""One-off cleanup: remove the duplicate Surf Excel row created by the first seed.

The merchant already had "Surf Excel Easy Wash 1kg" (SKU-SURF-1K). The first seed
inserted a second row for the same product because the catalogue entry is now
adopted by that existing row via ``existing_name``. This removes only the
duplicate row the seed itself created; its aliases cascade with it and are
re-created on the next seed run, pointing at the adopted row.
"""

import asyncio
import sys

from sqlalchemy import select, text

sys.path.insert(0, ".")

from app.database import AsyncSessionLocal  # noqa: E402
from app.models import InventoryItem  # noqa: E402

DUPLICATE_NAME = "Surf Excel Easy Wash Detergent Powder"
KEEP_NAME = "Surf Excel Easy Wash 1kg"


async def main() -> None:
    async with AsyncSessionLocal() as db:
        keep = (
            await db.execute(
                select(InventoryItem).where(InventoryItem.canonical_name == KEEP_NAME)
            )
        ).scalars().first()
        dup = (
            await db.execute(
                select(InventoryItem).where(
                    InventoryItem.sku.like("KIR-%"),
                    InventoryItem.canonical_name.like(f"{DUPLICATE_NAME}%"),
                )
            )
        ).scalars().first()

        if keep is None:
            print(f"aborting: '{KEEP_NAME}' not found, nothing deleted")
            return
        if dup is None:
            print(f"nothing to do: no seeded row for '{DUPLICATE_NAME}'")
            return

        sku = dup.sku
        await db.execute(
            text("DELETE FROM inventory_items WHERE sku = :sku"), {"sku": sku}
        )
        await db.commit()
        print(f"deleted duplicate {sku}; kept {KEEP_NAME} (id={keep.id})")


asyncio.run(main())

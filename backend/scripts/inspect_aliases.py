"""Read-only dump of existing aliases (safe: no writes)."""

import asyncio
import sys

from sqlalchemy import text

sys.path.insert(0, ".")

from app.database import engine  # noqa: E402


async def main() -> None:
    async with engine.connect() as conn:
        rows = (
            await conn.execute(
                text(
                    "SELECT a.id, a.raw_alias, a.inventory_item_id, i.canonical_name "
                    "FROM merchant_aliases a "
                    "LEFT JOIN inventory_items i ON i.id = a.inventory_item_id "
                    "ORDER BY a.id"
                )
            )
        ).fetchall()
        for r in rows:
            print(r)


asyncio.run(main())

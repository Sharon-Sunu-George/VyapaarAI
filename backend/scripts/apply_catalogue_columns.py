"""Apply the additive inventory_items columns that the catalogue needs.

This is the same migration the API runs on startup (app.main._ensure_inventory_columns);
it is exposed as a script so the seed can run against a database that predates the
columns. Every column is nullable, so this is safe to run repeatedly.
"""

import asyncio
import sys

sys.path.insert(0, ".")

from app.main import _INVENTORY_COLUMNS, _ensure_inventory_columns  # noqa: E402
from app.database import engine  # noqa: E402


async def main() -> None:
    async with engine.begin() as conn:
        print(f"dialect: {conn.dialect.name}")
        await _ensure_inventory_columns(conn)
    print("columns ensured:", ", ".join(_INVENTORY_COLUMNS))


asyncio.run(main())

"""Read-only inspection of the configured database (safe: no writes)."""

import asyncio
import sys

from sqlalchemy import text

sys.path.insert(0, ".")

from app.database import engine  # noqa: E402


async def main() -> None:
    async with engine.connect() as conn:
        dialect = conn.dialect.name
        print(f"dialect: {dialect}")
        rows = (
            await conn.execute(
                text(
                    "SELECT table_name FROM information_schema.tables "
                    "WHERE table_schema = 'public' ORDER BY table_name"
                )
            )
        ).fetchall() if dialect == "postgresql" else (
            await conn.execute(
                text("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
            )
        ).fetchall()
        print("tables:", [r[0] for r in rows])

        for table in ("inventory_items", "merchant_aliases", "customers", "orders", "order_items"):
            try:
                count = (await conn.execute(text(f"SELECT COUNT(*) FROM {table}"))).scalar()
                print(f"{table}: {count} rows")
            except Exception as exc:  # table may not exist yet
                print(f"{table}: ERROR {exc.__class__.__name__}")

        try:
            cats = (
                await conn.execute(
                    text(
                        "SELECT category, COUNT(*) FROM inventory_items "
                        "GROUP BY category ORDER BY COUNT(*) DESC"
                    )
                )
            ).fetchall()
            print("categories:", cats)
        except Exception as exc:
            print("categories ERROR", exc)

        try:
            sample = (
                await conn.execute(
                    text(
                        "SELECT id, sku, canonical_name, category, unit, unit_price, stock_qty "
                        "FROM inventory_items ORDER BY id LIMIT 20"
                    )
                )
            ).fetchall()
            print("sample inventory:")
            for r in sample:
                print("  ", r)
        except Exception as exc:
            print("sample ERROR", exc)


asyncio.run(main())

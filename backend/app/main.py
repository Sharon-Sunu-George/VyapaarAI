from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app.routers import aliases, customers, insights, inventory, orders
from app.services.adaption_client import is_custom_model_live


# Additive columns introduced after the first deployment. Existing databases
# predate them, and create_all() only creates missing tables, so they are added
# here. All of them are nullable, so this is safe to run on every startup.
_INVENTORY_COLUMNS: dict[str, str] = {
    "expiry_date": "VARCHAR(32)",
    "brand": "VARCHAR(120)",
    "subcategory": "VARCHAR(120)",
    "pack_sizes": "TEXT",
    "search_keywords": "TEXT",
}


async def _ensure_inventory_columns(conn) -> None:
    if conn.dialect.name == "sqlite":
        rows = (await conn.exec_driver_sql("PRAGMA table_info(inventory_items)")).fetchall()
        existing = {row[1] for row in rows}
    else:
        rows = (
            await conn.exec_driver_sql(
                "SELECT column_name FROM information_schema.columns "
                "WHERE table_name = 'inventory_items' AND table_schema = current_schema()"
            )
        ).fetchall()
        existing = {row[0] for row in rows}

    for column, ddl_type in _INVENTORY_COLUMNS.items():
        if column not in existing:
            await conn.exec_driver_sql(
                f"ALTER TABLE inventory_items ADD COLUMN {column} {ddl_type}"
            )


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await _ensure_inventory_columns(conn)
    yield



app = FastAPI(
    title="VyapaarAI API",
    description="AI-powered Bazaar Ledger & POS backend for Indian kirana retailers",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(orders.router)
app.include_router(inventory.router)
app.include_router(aliases.router)
app.include_router(customers.router)
app.include_router(insights.router)


@app.get("/health")
@app.get("/api/health")
async def health_check() -> dict:
    return {
        "status": "ok",
        "service": "vyapaarai-backend",
        "custom_model_live": await is_custom_model_live(),
    }

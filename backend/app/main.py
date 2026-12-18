from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app.routers import aliases, customers, insights, inventory, orders


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # Backward-compatible column check for existing SQLite databases
        if conn.dialect.name == "sqlite":
            cols = (
                await conn.exec_driver_sql("PRAGMA table_info(inventory_items)")
            ).fetchall()
            col_names = {row[1] for row in cols}
            if "expiry_date" not in col_names:
                await conn.exec_driver_sql(
                    "ALTER TABLE inventory_items ADD COLUMN expiry_date VARCHAR(32)"
                )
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
    return {"status": "ok", "service": "vyapaarai-backend"}

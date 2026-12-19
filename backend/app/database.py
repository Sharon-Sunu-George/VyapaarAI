import os
from collections.abc import AsyncGenerator

from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

load_dotenv()

is_vercel = bool(os.getenv("VERCEL"))
default_db = (
    "sqlite+aiosqlite:////tmp/vyapaar.db"
    if is_vercel
    else "sqlite+aiosqlite:///./vyapaarai.db"
)
raw_db_url = os.getenv("DATABASE_URL", "").strip()
if is_vercel and raw_db_url.startswith("sqlite") and "///./" in raw_db_url:
    # Vercel's filesystem is read-only except /tmp; override relative SQLite paths
    DATABASE_URL = "sqlite+aiosqlite:////tmp/vyapaar.db"
else:
    DATABASE_URL = raw_db_url or default_db

engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    future=True,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()

import os
from collections.abc import AsyncGenerator
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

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
connect_args: dict = {}

if is_vercel and raw_db_url.startswith("sqlite") and "///./" in raw_db_url:
    # Vercel's filesystem is read-only except /tmp; override relative SQLite paths
    DATABASE_URL = "sqlite+aiosqlite:////tmp/vyapaar.db"
elif raw_db_url.startswith(("postgres://", "postgresql://", "postgresql+asyncpg://")):
    parts = urlsplit(raw_db_url)
    scheme = "postgresql+asyncpg"
    query = dict(parse_qsl(parts.query))
    sslmode = query.pop("sslmode", None)
    query.pop("channel_binding", None)
    if sslmode and sslmode != "disable":
        connect_args["ssl"] = "require"
    DATABASE_URL = urlunsplit(
        (scheme, parts.netloc, parts.path, urlencode(query), parts.fragment)
    )
else:
    DATABASE_URL = raw_db_url or default_db

engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    future=True,
    connect_args=connect_args,
    pool_pre_ping=True,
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

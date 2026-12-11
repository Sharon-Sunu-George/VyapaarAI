from contextlib import asynccontextmanager
from typing import Optional

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, or_, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app.database import Base, engine, get_db
from app.models import Order, OrderItem, ProductAlias
from app.schemas import (
    ConfirmOrderRequest,
    DashboardInsights,
    ExtractImageResponse,
    ExtractRequest,
    ExtractionResult,
    OrderRead,
    ProductAliasRead,
    TopProduct,
)
from app.services.llm_service import extract_order
from app.services.memory_service import apply_merchant_memory, learn_product_alias
from app.services.ocr_service import extract_text_from_image


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="VyapaarAI Backend", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def extract_with_memory(raw_text: str, db: Session) -> ExtractionResult:
    extraction = await extract_order(raw_text)
    return apply_merchant_memory(db, extraction)


@app.post("/api/orders/extract", response_model=ExtractionResult)
async def extract_order_text(
    request: ExtractRequest, db: Session = Depends(get_db)
) -> ExtractionResult:
    return await extract_with_memory(request.raw_text, db)


@app.post("/api/orders/extract-image", response_model=ExtractImageResponse)
async def extract_order_image(
    file: UploadFile = File(...), db: Session = Depends(get_db)
) -> ExtractImageResponse:
    file_bytes = await file.read()
    try:
        extracted_text = await run_in_threadpool(extract_text_from_image, file_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    if not extracted_text.strip():
        raise HTTPException(
            status_code=422, detail="No readable text was found in the uploaded image."
        )

    extraction = await extract_with_memory(extracted_text, db)
    return ExtractImageResponse(
        extracted_text=extracted_text, extraction=extraction
    )


@app.post("/api/orders/confirm", response_model=OrderRead)
def confirm_order(
    request: ConfirmOrderRequest, db: Session = Depends(get_db)
) -> Order:
    order = Order(
        customer_name=request.customer_name.strip() or "Walk-in Customer",
        raw_input=request.raw_input,
        source_type=request.source_type,
        payment_status=request.payment_status,
        notes=request.notes,
        items=[
            OrderItem(
                raw_term=item.raw_term or item.product_name,
                product_name=item.product_name,
                quantity=item.quantity,
                unit=item.unit,
                confidence="confirmed",
            )
            for item in request.items
        ],
    )
    db.add(order)

    try:
        for item in request.items:
            if item.save_alias:
                learn_product_alias(db, item.raw_term, item.product_name)
        db.commit()
        db.refresh(order)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=500, detail="Could not save the confirmed order."
        ) from exc

    return order


@app.get("/api/orders", response_model=list[OrderRead])
def list_orders(
    search: Optional[str] = None, db: Session = Depends(get_db)
) -> list[Order]:
    statement = select(Order).options(selectinload(Order.items))
    if search and search.strip():
        term = f"%{search.strip()}%"
        statement = statement.where(
            or_(Order.customer_name.ilike(term), Order.raw_input.ilike(term))
        )
    statement = statement.order_by(Order.created_at.desc(), Order.id.desc())
    return list(db.scalars(statement).all())


@app.get("/api/aliases", response_model=list[ProductAliasRead])
def list_aliases(db: Session = Depends(get_db)) -> list[ProductAlias]:
    statement = select(ProductAlias).order_by(
        ProductAlias.usage_count.desc(), ProductAlias.alias_term.asc()
    )
    return list(db.scalars(statement).all())


@app.get("/api/dashboard/insights", response_model=DashboardInsights)
def get_dashboard_insights(db: Session = Depends(get_db)) -> DashboardInsights:
    total_orders = db.scalar(select(func.count(Order.id))) or 0
    pending_payments = db.scalar(
        select(func.count(Order.id)).where(Order.payment_status == "pending")
    ) or 0
    learned_aliases_count = db.scalar(select(func.count(ProductAlias.id))) or 0

    top_products_query = (
        select(
            OrderItem.product_name,
            func.count(func.distinct(OrderItem.order_id)).label("order_count"),
        )
        .group_by(OrderItem.product_name)
        .order_by(
            func.count(func.distinct(OrderItem.order_id)).desc(),
            OrderItem.product_name.asc(),
        )
        .limit(5)
    )
    top_products = [
        TopProduct(product=product_name, orders=order_count)
        for product_name, order_count in db.execute(top_products_query).all()
    ]

    return DashboardInsights(
        total_orders=total_orders,
        pending_payments=pending_payments,
        learned_aliases_count=learned_aliases_count,
        top_products=top_products,
    )

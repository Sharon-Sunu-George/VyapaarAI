from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Customer, LedgerTransaction
from app.schemas import (
    CustomerCreate,
    CustomerRead,
    CustomerUpdate,
    LedgerTransactionRead,
    SettlePaymentRequest,
)

router = APIRouter(prefix="/api/customers", tags=["customers"])


@router.get("", response_model=list[CustomerRead])
async def list_customers(db: AsyncSession = Depends(get_db)) -> list[Customer]:
    stmt = select(Customer).order_by(Customer.current_balance.desc(), Customer.name.asc())
    return list((await db.execute(stmt)).scalars().all())


@router.post("", response_model=CustomerRead)
async def create_customer(
    payload: CustomerCreate, db: AsyncSession = Depends(get_db)
) -> Customer:
    customer = Customer(**payload.model_dump())
    db.add(customer)
    await db.commit()
    await db.refresh(customer)
    return customer


@router.post("/{customer_id}/udhaar", response_model=CustomerRead)
async def record_customer_udhaar(
    customer_id: int,
    payload: SettlePaymentRequest,
    db: AsyncSession = Depends(get_db),
) -> Customer:
    customer = (
        await db.execute(select(Customer).where(Customer.id == customer_id))
    ).scalars().first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found.")

    customer.current_balance = round(customer.current_balance + payload.amount, 2)
    db.add(
        LedgerTransaction(
            customer_id=customer.id,
            order_id=None,
            type="debit_order",
            amount=payload.amount,
            note=payload.note or "Manual Udhaar entry",
        )
    )
    await db.commit()
    await db.refresh(customer)
    return customer


@router.patch("/{customer_id}", response_model=CustomerRead)
async def update_customer(
    customer_id: int, payload: CustomerUpdate, db: AsyncSession = Depends(get_db)
) -> Customer:
    customer = (
        await db.execute(select(Customer).where(Customer.id == customer_id))
    ).scalars().first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found.")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(customer, field, value)

    await db.commit()
    await db.refresh(customer)
    return customer


@router.get("/{customer_id}/transactions", response_model=list[LedgerTransactionRead])
async def list_customer_transactions(
    customer_id: int, db: AsyncSession = Depends(get_db)
) -> list[LedgerTransaction]:
    stmt = (
        select(LedgerTransaction)
        .where(LedgerTransaction.customer_id == customer_id)
        .order_by(LedgerTransaction.created_at.desc())
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/{customer_id}/settle", response_model=CustomerRead)
async def settle_customer_payment(
    customer_id: int,
    payload: SettlePaymentRequest,
    db: AsyncSession = Depends(get_db),
) -> Customer:
    customer = (
        await db.execute(select(Customer).where(Customer.id == customer_id))
    ).scalars().first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found.")

    customer.current_balance = max(0.0, round(customer.current_balance - payload.amount, 2))
    db.add(
        LedgerTransaction(
            customer_id=customer.id,
            order_id=None,
            type="credit_payment",
            amount=payload.amount,
            note=payload.note,
        )
    )
    await db.commit()
    await db.refresh(customer)
    return customer
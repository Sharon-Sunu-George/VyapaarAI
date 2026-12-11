# Backend

This directory will hold the **VyapaarAI** backend service.

## Planned Stack

- **Framework:** Python, FastAPI
- **Validation:** Pydantic
- **Database:** SQLite with SQLAlchemy
- **OCR:** PaddleOCR (subject to evaluation and testing)
- **Model Integration:** Inference wrapper for the adapted language model and merchant memory lookup

## What Belongs Here

- FastAPI application entry point and API route handlers
- Pydantic request/response schemas
- SQLAlchemy models and database session management
- Merchant memory service (product alias resolution and correction tracking)
- OCR preprocessing and extraction pipeline
- Deterministic business logic (totals, validation, status transitions, dashboard summaries)
- Backend unit and integration tests

> **Status:** Not yet implemented. See [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md) and [`docs/API_CONTRACT.md`](../docs/API_CONTRACT.md) for the planned design.

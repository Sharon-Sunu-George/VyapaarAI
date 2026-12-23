# VyapaarAI

**AI-powered Bazaar Ledger & POS assistant for Indian *kirana* stores — turning informal text and handwritten *parchi* orders into structured bills, inventory updates, and digital *khata* (*udhaar*) records.**

---

## Why VyapaarAI?

Neighbourhood *kirana* shops receive daily orders in messy, informal formats: WhatsApp messages, Hinglish/regional transliterations, and photos of handwritten shopping slips (*parchis*). Generic POS software expects strict SKU entry, which is too slow at the counter.

VyapaarAI lets shopkeepers keep taking orders the way customers already send them—then converts those inputs into reviewable, ledger-matched drafts with **mandatory human confirmation** before saving.

---

## Key Features

- **Informal Order Capture (Text & Image)**
  - Paste typed orders (English, Hinglish, Kannada/regional transliterations) or upload a photo of a handwritten *parchi*.
  - Multi-layer AI extraction with strict Pydantic / JSON validation.
- **Authoritative Ledger Reconciliation & Pack-Weight Matching**
  - Extracted items are reconciled directly against the live inventory ledger and merchant aliases so prices always come from the database, never AI guesses.
  - Bulk weight requests (e.g. `2kg` vs a `5kg` pack SKU) default to `1` pack and flag the row for review instead of silently multiplying weight.
  - Automatic **in-stock substitution** suggests similar in-stock brands/packs when an item is out of stock, and excludes unavailable items from the final confirmed order.
- **Merchant Memory (Alias Learning)**
  - Database-backed alias table (`merchant_aliases`) using `rapidfuzz` fuzzy matching.
  - When a shopkeeper corrects a mapping during review, VyapaarAI remembers it for future orders (view, add, or delete learned nicknames in the UI).
- **16-Category Indian Kirana Catalogue**
  - Idempotent seed scripts in `backend/seed/catalogue/` covering Groceries & Staples, Oils & Ghee, Spices & Masalas, Snacks, Beverages, Dairy & Bakery, Vegetables, Fruits, Household Cleaning, Personal Care, Home & Kitchen, Pooja Items, Baby Products, Stationery, Pet Supplies, and Other Essentials.
  - Includes regional names and search keywords (English, Hindi/Hinglish, Kannada, Tamil) plus `brand`, `subcategory`, and `pack_sizes`.
- **Inventory & Expiry Management**
  - Search by SKU, name, brand, subcategory, keywords, or merchant alias.
  - Quick restock (`+5`), full SKU edit modal, low-stock alerts, and expiry status tracking.
- **Digital Khata (*Udhaar*) Ledger**
  - Track customer credit balances, credit limits, and debit/credit transaction history.
  - Supports **Cash**, **UPI (QR code)**, and **Udhaar** payments, quick-settlement chips, and automatic surfacing of `Udhaar: ₹...` notes from pasted/OCR order text.
- **Offline-First Resilience & Receipt Printing**
  - Graceful `localStorage` fallback if the backend is temporarily unreachable.
  - Live header indicator showing backend sync status (`Synced` / `Offline`) and custom model health dot (green = hosted model live, amber = synced using fallback AI, red = offline).
  - Isolated 80mm thermal receipt slip preview/printing and WhatsApp summary share.

---

## How the AI Pipeline Works

```text
  Text / Handwritten Parchi Image
                │
                ▼
     ┌─────────────────────┐
     │  Extraction Layer   │
     └──────────┬──────────┘
                │
    Backend (/api/orders/extract)         Frontend (/api/ai/extract)
    1. CUSTOM_MODEL_URL (optional         1. Google Gemini API (text +
       Qwen3.5-4B + LoRA endpoint)           vision OCR, model fallback)
    2. Adaption SDK                       2. Offline deterministic parser
    3. Google Gemini API (text/vision)             │
    4. Local regex fallback                        ▼
                │                    reconcileItemsWithLedger()
                ▼                    (aliases, SKUs, pack weights,
      _parse_model_output()           authoritative DB prices)
      + resolve_item_with_memory()
                │
                ▼
   Mandatory Human Review & Edit UI
                │
                ▼
   Confirm Order → Update Stock, Khata & Merchant Memory
```

- **Normalized Output Schema:** Every extraction backend outputs validated `[{"raw_name", "quantity", "unit"}]` items before ledger matching.
- **ML Dataset Pipeline (`ml-adaption/`):** Contains synthetic Hinglish/Kannada dataset generation (`generate_dataset.py`) and audit tooling (`audit_dataset.py`, `audit_report.json`: `360` prompts, `0` schema errors, `0` train/eval duplicates). Training weights/logs are not stored in this repository.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 15, React 19, TypeScript, Tailwind CSS, `lucide-react`, `qrcode.react` |
| **Backend** | Python, FastAPI, Pydantic v2, Uvicorn, `httpx`, `rapidfuzz`, `python-dotenv` |
| **Database** | Neon PostgreSQL (`SQLAlchemy 2.0` + `asyncpg`) with SQLite (`aiosqlite`) fallback |
| **AI & OCR** | Google Gemini API (text & vision OCR), Adaption SDK, optional `CUSTOM_MODEL_URL` (Qwen3.5-4B + LoRA via Kaggle/ngrok), local regex fallback |
| **Deployment** | Vercel multi-service (`vercel.json` routing `/api/ai/*` → frontend, `/api/*` → backend) + Neon CLI |

---

## Repository Structure

```text
VyapaarAI/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, startup column check, /api/health
│   │   ├── database.py          # Async SQLAlchemy engine (Neon Postgres / SQLite)
│   │   ├── models.py            # ORM models (inventory, aliases, customers, orders, ledger)
│   │   ├── schemas.py           # Pydantic v2 request/response schemas
│   │   ├── routers/             # orders, inventory, aliases, customers, insights
│   │   └── services/            # adaption_client.py, extractor.py, memory.py
│   ├── seed/catalogue/          # Idempotent 16-category Indian kirana seed data
│   ├── scripts/                 # DB inspection, validation, and verification scripts
│   └── requirements.txt
├── frontend/
│   ├── src/app/
│   │   ├── page.tsx             # Main workspace shell & live health indicators
│   │   └── api/ai/extract/      # Next.js AI extraction & ledger reconciliation route
│   ├── src/components/          # Overview, OrderCapture, Orders, InventoryMemory, Khata, PrintSlip
│   ├── src/lib/api.ts           # Typed API client with localStorage offline fallback
│   └── src/types/vyapaar.ts     # Shared TypeScript interfaces
├── ml-adaption/                 # Synthetic dataset generator, eval & audit pipeline
├── docs/                        # ARCHITECTURE.md & API_CONTRACT.md
├── neon.ts                      # Neon CLI config
└── vercel.json                  # Multi-service deployment routing
```

---

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/Sharon-Sunu-George/VyapaarAI.git
cd VyapaarAI
```

### 2. Start the Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend/.env with your DATABASE_URL, GEMINI_API_KEY, and optional CUSTOM_MODEL_URL / ADAPTION_API_KEY
uvicorn app.main:app --reload
```

- API runs at `http://localhost:8000`
- Interactive Swagger docs at `http://localhost:8000/docs`
- Health check at `http://localhost:8000/api/health`

*(Optional)* Seed the 16-category kirana catalogue into your configured database:

```powershell
python -m seed.seed_catalogue
```

### 3. Start the Frontend (Next.js)

In a separate terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. In development, API calls automatically target `http://localhost:8000` (and `/api/ai/extract` runs on Next.js).

### Environment Variables (`backend/.env`)

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | Optional | Neon PostgreSQL URL (falls back to local SQLite if unset) |
| `GEMINI_API_KEY` | Recommended | Text extraction and handwritten *parchi* Vision OCR |
| `GEMINI_MODEL` | Optional | Preferred Gemini model override |
| `CUSTOM_MODEL_URL` | Optional | External custom model `/extract` endpoint (e.g. Kaggle/ngrok) |
| `ADAPTION_API_KEY` / `ADAPTION_MODEL` | Optional | Adaption SDK credentials for hosted extraction |

---

## Useful Verification Commands

```powershell
# Type-check frontend
cd frontend
npx tsc --noEmit

# Validate catalogue data offline (no DB needed)
cd backend
python scripts\validate_catalogue.py

# Verify seeded catalogue & multilingual search in the live DB
python scripts\verify_catalogue.py
```

---

## Git Workflow

1. Branch from `main` using descriptive names (e.g. `feat/khata-filters`, `fix/order-matching`).
2. Keep commits focused and run `npx tsc --noEmit` before pushing frontend changes.
3. **Never commit** `.env` files, API keys, ngrok tokens, local `.db` files, `node_modules/`, `.venv/`, or model weights.

---

## License

This project is licensed under the MIT License. See [`LICENSE`](LICENSE) for details.

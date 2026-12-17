# VyapaarAI

**AI-powered business assistant for neighbourhood retailers, turning informal orders into organized business records.**

---

## Project Overview

VyapaarAI is a software project built for small neighbourhood retailers in India—particularly grocery and *kirana* stores. Its goal is to help shopkeepers convert everyday, informal business inputs into structured, verifiable digital records without forcing them to change how their customers place orders.

Shopkeepers routinely receive business information in unstructured formats:

- Typed customer orders (via chat or quick notes, often in mixed English, Hindi, or regional transliterations)
- Handwritten shopping lists on paper
- Product names and shorthand quantities
- Supplier invoices and bills
- Payment and credit (*udhaar*) notes

VyapaarAI pairs Optical Character Recognition (OCR) with an adapted language model and a shop-specific memory system to parse these inputs into structured drafts. Every extracted record is presented to the shopkeeper for review and correction before it is saved.

---

## Problem Statement

Neighbourhood kirana stores handle high daily transaction volumes with informal workflows. Customers send lists as WhatsApp text, voice-transcribed notes, or photos of handwritten slips. Tracking items, quantities, supplier bills, and credit balances manually in notebooks leads to missed items, calculation errors, and difficulty reviewing daily sales or outstanding credit.

Generic accounting or POS software often requires strict, manual data entry using standardized SKUs, which is too slow for busy shopkeepers and does not handle local product nicknames, mixed-language shorthand, or handwritten lists.

---

## Proposed Solution

VyapaarAI bridges the gap between informal inputs and structured bookkeeping by:

1. Accepting raw text or images of handwritten lists and bills.
2. Extracting text from images via OCR and interpreting the content with a compact, domain-adapted language model.
3. Resolving shop-specific product aliases (e.g., local shorthand or brand preferences) using a separate database-backed merchant memory rather than baking store-specific data into the model weights.
4. Enforcing deterministic backend validation and **mandatory human-in-the-loop confirmation** before any record is committed to the database.

---

## How VyapaarAI Works

The planned end-to-end workflow follows seven steps:

1. **Input:** The shopkeeper enters a typed order or uploads an image (handwritten list or bill).
2. **OCR Extraction:** If the input is an image, OCR extracts the raw text.
3. **AI Interpretation:** An adapted language model parses the raw text into a structured draft (items, quantities, units, customer/payment hints).
4. **Merchant Memory Resolution:** Store-specific product aliases and past corrections are applied from a dedicated database lookup.
5. **Backend Validation:** Deterministic backend rules validate schemas, units, quantities, and totals.
6. **Human Verification:** The shopkeeper reviews the parsed draft, edits any mistakes, and confirms the order. **Human confirmation is mandatory before saving.**
7. **Persistence:** Confirmed records are stored in the SQLite database and reflected in order history and summaries.

---

## Core Planned Features

*These are the planned product capabilities; the backend API and data persistence are implemented, while OCR and model integration remain dependent on optional local services.*

- **Informal Order Parsing:** Convert free-form typed text and handwritten list images into structured line items.
- **Mandatory Review & Correction UI:** Side-by-side or inline review screen where the shopkeeper verifies, edits, or rejects AI-extracted items before saving.
- **Merchant Memory (Alias & Correction Learning):** Database-backed mapping of informal/local item names to a shop's canonical products, updated when the shopkeeper corrects a parsed item.
- **Order & Record Management:** Searchable list of confirmed orders with line-item details and payment/credit status.
- **Basic Business Summary:** Daily/periodic overview of confirmed orders, item counts, and payment/credit totals.
- **Supplier Bill Intake (Future Scope):** Parsing incoming supplier invoices into structured stock/expense records.

---

## AI Architecture Overview

VyapaarAI separates responsibilities across three distinct layers so that no single component is overloaded:

1. **General Model Intelligence (Fine-Tuned SLM):**
   - Responsible for understanding noisy, mixed-language retail text (quantities, units, item boundaries, payment intent).
   - Trained via fine-tuning on retail/kirana order patterns rather than memorizing individual shop inventories.
2. **Merchant Memory (Database-Backed):**
   - Stores shop-specific product aliases, preferred units, and historical shopkeeper corrections in SQLite.
   - Keeps personalization fast, inspectable, and isolated per shop without retraining the model.
3. **Deterministic Backend Logic:**
   - Handles schema validation (Pydantic), arithmetic calculations, state transitions, and persistence (SQLAlchemy).
   - Ensures the AI never directly writes unvalidated or unconfirmed data to the database.

For a detailed breakdown and system diagram, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Planned Technology Stack

| Layer | Planned Technology | Notes |
| :--- | :--- | :--- |
| **Frontend** | Next.js, React, TypeScript, Tailwind CSS | Web UI for order entry, review, and summaries |
| **Backend** | Python, FastAPI | REST API and orchestration |
| **Validation** | Pydantic | Strict request/response and draft validation |
| **Database** | SQLite with SQLAlchemy | Local relational storage and merchant memory |
| **OCR** | PaddleOCR | Subject to evaluation and accuracy testing on handwritten lists |
| **AI Training** | Adaption Labs Adaptive Data & AutoScientist | Dataset curation and fine-tuning workflows |
| **Initial Model Candidate** | Qwen 3.5 0.8B | Subject to availability, hardware constraints, and training results |

*Note: The backend API is implemented. Image OCR is optional, and model inference requires a configured compatible local or hosted endpoint.*

---

## Repository Structure

```text
VyapaarAI/
├── backend/              # FastAPI service, DB models, OCR & inference wrappers
│   └── README.md
├── frontend/             # Planned Next.js + TypeScript + Tailwind web application
│   └── README.md
├── ml-adaption/          # Planned model fine-tuning and evaluation scripts
│   ├── dataset/          # Dataset schemas, formatting scripts, and small manifests
│   │   └── README.md
│   └── README.md
├── sample-data/          # Anonymized/synthetic sample orders and test inputs
│   └── README.md
├── docs/                 # Architecture and API planning documentation
│   ├── ARCHITECTURE.md
│   └── API_CONTRACT.md
├── .gitignore            # Git ignore rules for Python, Node/Next.js, SQLite, secrets, and ML artifacts
├── LICENSE               # MIT License
└── README.md             # Project overview and documentation
```

---

## Development Status

**Current Stage:** Backend API and persistence implementation, with frontend integration in progress.

- **Implemented:** FastAPI order extraction and confirmation routes, SQLite models and persistence, merchant alias memory, configurable LLM integration, and frontend application scaffolding.
- **Not Yet Production-Ready:** OCR dependencies and model hosting/training; extraction requires a configured LLM endpoint.

No model has been fine-tuned, and OCR remains an optional integration.

---

## Team Contribution Instructions

VyapaarAI is being developed by a four-person student team. To keep work organized while modules are being built:

### Suggested Area Ownership

| Role / Focus Area | Primary Directories | Planned Responsibilities |
| :--- | :--- | :--- |
| **1. Backend & Database** | `backend/`, `docs/API_CONTRACT.md` | FastAPI endpoints, Pydantic schemas, SQLAlchemy models, SQLite setup, deterministic validation, and merchant memory lookup |
| **2. Frontend & Review UI** | `frontend/` | Next.js app, order entry/upload flows, mandatory human confirmation & correction UI, order history, and summary views |
| **3. ML Adaptation & Evaluation** | `ml-adaption/`, `sample-data/` | Dataset curation with Adaptive Data, fine-tuning experiments with AutoScientist, prompt/schema design, and parsing evaluation |
| **4. OCR & Pipeline Integration** | `backend/`, `sample-data/`, `docs/` | PaddleOCR evaluation on handwritten lists, image preprocessing, end-to-end parse pipeline integration, and testing |

*Note: Feature ownership remains organized by these areas as development continues.*

### Git Workflow

1. Create a feature branch from `main` using a descriptive name (e.g., `docs/api-updates`, `feat/backend-scaffold`, `ml/dataset-schema`).
2. Keep commits focused and clear.
3. **Never commit** `.env` files, API keys, credentials, SQLite `.db` files, `node_modules/`, Python virtual environments, model weights/checkpoints, or private customer data.
4. Open a pull request into `main` for team review before merging.

---

## Setup Instructions

To clone the repository locally:

```bash
git clone <repository-url>
cd VyapaarAI
```

### Backend

From the repository root, install and start the FastAPI service in PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload
```

The backend runs at `http://localhost:8000`; interactive API documentation is
available at `http://localhost:8000/docs`. Configure an Ollama-compatible LLM
endpoint in `backend/.env`. Image OCR is optional and requires Pillow, numpy,
and either PaddleOCR or EasyOCR.

Frontend and ML setup instructions are maintained in their respective
directory READMEs.

---

## Future Roadmap

1. **Phase 1 — Foundation & Contracts:** Finalize API contract, database schema, and sample dataset format. *(In progress)*
2. **Phase 2 — Core Backend & Persistence:** Scaffold FastAPI, SQLite/SQLAlchemy models, and order confirmation endpoints.
3. **Phase 3 — Frontend & Review Workflow:** Build Next.js UI for order entry, mandatory shopkeeper review/correction, and order listing.
4. **Phase 4 — OCR & Model Adaptation:** Evaluate PaddleOCR on sample handwritten lists and run initial fine-tuning experiments on the candidate model.
5. **Phase 5 — Merchant Memory & Integration:** Connect alias resolution and correction feedback loop to the database and verify end-to-end flow.

---

## Recent Updates & Improvements

- **AI Order Extraction & Multimodal OCR Fallback:**
  - Configured `gemini-3.8-flash` as the primary multimodal model with automatic fallback (`gemini-3.5-flash-lite` → `gemini-3-flash-preview` → `gemini-2.5-flash`) on `404`/`503`/`429` or `15s` timeouts, plus local `backend/.env` fallback for `GEMINI_API_KEY`.
  - Added Indian *kirana* unit normalization (`bori`, `peti`, `tin`, `bottle`, `dabba`, etc.) and prefix/pack-size stripping (`"2kg chini"` → `"chini"`) for accurate catalog and Merchant Memory matching.
- **Full 5-Module Kirana Workflow & State Safety:**
  - **Post-Confirmation Receipt Flow:** Lifted receipt modal state so shopkeepers can print 80mm slips, share on WhatsApp, start a new order, or return to Overview without duplicate submissions.
  - **Tab State & Draft Persistence:** Preserved in-progress order drafts, uploaded *parchi* images, and form inputs across all 5 tabs (`Overview`, `New Order`, `Orders`, `Inventory & Memory`, `Khata`).
  - **Merchant Memory & Inventory Management:** Added **Stock Catalog** and **Merchant Memory** sub-tabs (view/add/delete learned aliases), `+5` quick restock, full SKU editing, `expiry_date` persistence in SQLite, and `ConfirmDialog` safety on destructive actions.
  - **Khata / Udhaar Ledger:** Added **Add Customer**, **Edit Customer** (phone & credit limit), manual **Add Udhaar** entries, quick-settlement chips (`Full`, `50%`, `₹500`, `₹1,000`), and `Cash`/`UPI` payment modes.
  - **Order Review & Dashboard:** Added a searchable SKU picker with inline `+ Add New SKU`, `Memory Match` / `Catalog Match` / `Needs Check` badges, `pending_reviews_count` alerts with **Resume Review & Confirm**, and a live `Synced` / `Offline` backend indicator.
- **Warm Kirana Studio UI & Mobile Ergonomics:**
  - Applied warm retail color tokens (`#F8F7F3` background, `#347A55` primary, `#E8E6DF` borders), `JetBrains Mono` for order IDs/OTPs/receipts, stacked mobile cards, `44px` touch targets, and `16px` mobile inputs.

---

## License

This project is licensed under the MIT License. See [`LICENSE`](LICENSE) for details.

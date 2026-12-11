# VyapaarAI — System Architecture (Planned)

> **Status:** Planned design. None of the runtime components described below are implemented yet.

## 1. Architectural Overview

VyapaarAI is designed as a modular web application with a clear separation between user-facing review workflows, AI-assisted parsing, shop-specific memory, and deterministic backend validation.

A core design principle is **mandatory human-in-the-loop confirmation**: AI outputs are treated strictly as untrusted drafts until a shopkeeper reviews, edits if needed, and explicitly confirms them.

---

## 2. System Diagram

```mermaid
flowchart TD
    User["Shopkeeper (Next.js Frontend)"] -->|"1. Enter text or upload image"| API["FastAPI Backend"]
    API -->|"2. Image input"| OCR["OCR Module (PaddleOCR - Planned)"]
    OCR -->|"Raw extracted text"| API
    API -->|"3. Parse raw text"| SLM["Adapted Language Model (Qwen 3.5 0.8B Candidate)"]
    SLM -->|"Structured draft JSON"| API
    API -->|"4. Resolve product aliases"| Memory["Merchant Memory (SQLite)"]
    Memory -->|"Matched canonical items"| API
    API -->|"5. Validate schema & rules (Pydantic)"| API
    API -->|"Draft order for review"| User
    User -->|"6. Review, correct & confirm"| API
    API -->|"7. Persist confirmed order & alias updates"| DB["SQLite Database (SQLAlchemy)"]
```

---

## 3. Component Responsibilities

### Frontend (Next.js, React, TypeScript, Tailwind CSS)
- Provides the shopkeeper interface for entering typed orders or uploading images (handwritten lists, supplier bills).
- Displays the parsed draft order alongside the original input for verification.
- Allows editing item names, quantities, units, prices, and payment/credit status before submission.
- Displays confirmed order history and summary views.

### Backend (Python, FastAPI, Pydantic)
- Exposes REST endpoints defined in [`API_CONTRACT.md`](./API_CONTRACT.md).
- Orchestrates the parsing pipeline (routing images to OCR, passing text to the language model, applying merchant memory).
- Enforces strict schema validation using Pydantic.
- Executes all deterministic business logic (totals, unit normalization, status validation, dashboard aggregations).
- Never persists AI-extracted orders automatically; only saves records upon explicit confirmation requests.

### OCR Module (PaddleOCR — Subject to Testing)
- Converts uploaded images (handwritten shopping lists, printed or handwritten bills) into raw text.
- Handles basic image preprocessing if required.
- Accuracy on real-world, low-light, or cursive/mixed-script kirana lists will be evaluated before finalizing the OCR approach.

### Adapted Language Model (Adaption Labs / Qwen 3.5 0.8B Candidate)
- Interprets unstructured, noisy, or mixed-language (e.g., English + Hindi transliteration) text into a structured draft JSON format.
- Identifies candidate item names, quantities, units, and payment/credit hints.
- Trained using Adaption Labs Adaptive Data and AutoScientist (planned; not yet fine-tuned).

### Merchant Memory & Database (SQLite + SQLAlchemy)
- **Order & Record Storage:** Stores confirmed orders, line items, customer/credit metadata, and timestamps.
- **Merchant Memory:** Stores shop-specific mappings between informal/local aliases (e.g., `"chawal"`, `"1kg tata"`, `"amul blue"`) and the shop's canonical item names, along with corrections made by the shopkeeper during review.

---

## 4. Complete Order-Processing Workflow

1. **Input Submission:** The shopkeeper types an order or uploads an image in the frontend and sends it to `POST /api/orders/parse`.
2. **OCR Extraction (Conditional):** If an image is provided, the backend invokes the OCR module to extract raw text.
3. **AI Interpretation:** The backend sends the raw text to the adapted language model, which returns an unvalidated structured draft.
4. **Merchant Memory Resolution:** The backend queries the merchant memory table to resolve known shop-specific product aliases and apply prior correction patterns.
5. **Deterministic Validation:** Pydantic schemas and backend rules validate data types, quantities, units, and compute any available line/order totals. Missing or ambiguous fields are flagged for review.
6. **Shopkeeper Review & Correction:** The draft is returned to the frontend. The shopkeeper inspects the extracted items, fixes any OCR/AI errors, and clicks confirm.
7. **Confirmation & Persistence:** The frontend sends the confirmed payload to `POST /api/orders`. The backend validates it again, saves the confirmed order in SQLite, and optionally records any shopkeeper corrections back into Merchant Memory for future orders.

---

## 5. Separation of Concerns: AI vs. Memory vs. Deterministic Logic

Keeping these three responsibilities separate prevents common failure modes in AI-assisted business software:

| Concern | Handled By | Why It Belongs Here |
| :--- | :--- | :--- |
| **General Retail Language Understanding** | **Fine-Tuned Language Model** | Learning how informal Indian retail orders are phrased (shorthand, Hinglish, unit patterns, quantity-item pairing) generalizes across shops and is best learned via fine-tuning. |
| **Shop-Specific Knowledge & Aliases** | **Merchant Memory (SQLite)** | Every kirana store has its own local product nicknames, preferred brands, and customer shorthand. Storing this in a database makes updates instant, reversible, and isolated per shop without retraining the model. |
| **Validation, Arithmetic & State** | **Deterministic Backend (FastAPI + Pydantic)** | Language models should not be trusted for exact arithmetic, schema guarantees, or database writes. The backend enforces types, calculates totals, checks constraints, and ensures nothing is saved without human confirmation. |

# VyapaarAI — Initial API Contract (Planned)

> **Status:** **PLANNED — NOT IMPLEMENTED.**
> This document defines the proposed REST API endpoints and example payloads for team alignment. Endpoint paths, field names, and validation rules may evolve as the backend and ML schema are developed.

---

## Conventions

- **Base Path:** `/api`
- **Content-Type:** `application/json` (except `POST /api/orders/parse` when uploading an image via `multipart/form-data`, or base64/JSON if standardized later)
- **Human Confirmation Rule:** Parsing endpoints **never** write confirmed orders to the database. Only `POST /api/orders` persists a confirmed order.

---

## 1. `POST /api/orders/parse` *(Planned)*

**Responsibility:** Accepts a raw typed order or an uploaded image, runs OCR (if image) + AI interpretation + merchant memory alias resolution + Pydantic validation, and returns a structured **draft** for shopkeeper review. Does **not** save the order to the database.

### Example Request (Text Input)

```json
{
  "input_type": "text",
  "raw_text": "2kg aashirvaad atta, 1 amul milk blue, 500g sugar - ramesh udhaar"
}
```

*(For image uploads, the endpoint is planned to accept `multipart/form-data` with an `image` file field and `input_type="image"`.)*

### Example Response (`200 OK`)

```json
{
  "draft_id": "draft_01J...",
  "input_type": "text",
  "extracted_text": "2kg aashirvaad atta, 1 amul milk blue, 500g sugar - ramesh udhaar",
  "customer_name": "Ramesh",
  "payment_status": "credit",
  "items": [
    {
      "raw_name": "aashirvaad atta",
      "resolved_name": "Aashirvaad Whole Wheat Atta",
      "quantity": 2.0,
      "unit": "kg",
      "unit_price": null,
      "line_total": null,
      "alias_matched": true,
      "needs_review": false
    },
    {
      "raw_name": "amul milk blue",
      "resolved_name": "Amul Taaza Toned Milk 500ml",
      "quantity": 1.0,
      "unit": "packet",
      "unit_price": null,
      "line_total": null,
      "alias_matched": true,
      "needs_review": false
    },
    {
      "raw_name": "sugar",
      "resolved_name": "Sugar",
      "quantity": 500.0,
      "unit": "g",
      "unit_price": null,
      "line_total": null,
      "alias_matched": false,
      "needs_review": true
    }
  ],
  "warnings": [
    "Prices not specified; please review before confirming."
  ]
}
```

---

## 2. `POST /api/orders` *(Planned)*

**Responsibility:** Persists a shopkeeper-confirmed order to SQLite after deterministic backend validation. If the shopkeeper corrected any item names compared to the parsed draft, those corrections may be recorded in Merchant Memory.

### Example Request

```json
{
  "customer_name": "Ramesh",
  "payment_status": "credit",
  "raw_input_text": "2kg aashirvaad atta, 1 amul milk blue, 500g sugar - ramesh udhaar",
  "confirmed_by_user": true,
  "items": [
    {
      "raw_name": "aashirvaad atta",
      "item_name": "Aashirvaad Whole Wheat Atta",
      "quantity": 2.0,
      "unit": "kg",
      "unit_price": 45.0
    },
    {
      "raw_name": "amul milk blue",
      "item_name": "Amul Taaza Toned Milk 500ml",
      "quantity": 1.0,
      "unit": "packet",
      "unit_price": 27.0
    },
    {
      "raw_name": "sugar",
      "item_name": "Loose White Sugar",
      "quantity": 0.5,
      "unit": "kg",
      "unit_price": 44.0
    }
  ]
}
```

### Example Response (`201 Created`)

```json
{
  "id": 1,
  "customer_name": "Ramesh",
  "payment_status": "credit",
  "total_amount": 139.0,
  "item_count": 3,
  "created_at": "2026-12-11T12:30:00Z",
  "items": [
    {
      "id": 1,
      "item_name": "Aashirvaad Whole Wheat Atta",
      "quantity": 2.0,
      "unit": "kg",
      "unit_price": 45.0,
      "line_total": 90.0
    },
    {
      "id": 2,
      "item_name": "Amul Taaza Toned Milk 500ml",
      "quantity": 1.0,
      "unit": "packet",
      "unit_price": 27.0,
      "line_total": 27.0
    },
    {
      "id": 3,
      "item_name": "Loose White Sugar",
      "quantity": 0.5,
      "unit": "kg",
      "unit_price": 44.0,
      "line_total": 22.0
    }
  ]
}
```

*Note: `total_amount` and `line_total` are computed deterministically by the backend.*

---

## 3. `GET /api/orders` *(Planned)*

**Responsibility:** Returns a paginated list of confirmed orders, with optional filtering (e.g., by `payment_status` or date).

### Example Query Parameters

- `limit` (optional, integer, default e.g. `20`)
- `offset` (optional, integer, default `0`)
- `payment_status` (optional, e.g. `paid`, `credit`, `partial`)

### Example Response (`200 OK`)

```json
{
  "total": 1,
  "limit": 20,
  "offset": 0,
  "orders": [
    {
      "id": 1,
      "customer_name": "Ramesh",
      "payment_status": "credit",
      "total_amount": 139.0,
      "item_count": 3,
      "created_at": "2026-12-11T12:30:00Z"
    }
  ]
}
```

---

## 4. `GET /api/orders/{id}` *(Planned)*

**Responsibility:** Returns the full details and line items for a single confirmed order by its ID.

### Example Response (`200 OK`)

```json
{
  "id": 1,
  "customer_name": "Ramesh",
  "payment_status": "credit",
  "total_amount": 139.0,
  "item_count": 3,
  "raw_input_text": "2kg aashirvaad atta, 1 amul milk blue, 500g sugar - ramesh udhaar",
  "created_at": "2026-12-11T12:30:00Z",
  "items": [
    {
      "id": 1,
      "item_name": "Aashirvaad Whole Wheat Atta",
      "quantity": 2.0,
      "unit": "kg",
      "unit_price": 45.0,
      "line_total": 90.0
    },
    {
      "id": 2,
      "item_name": "Amul Taaza Toned Milk 500ml",
      "quantity": 1.0,
      "unit": "packet",
      "unit_price": 27.0,
      "line_total": 27.0
    },
    {
      "id": 3,
      "item_name": "Loose White Sugar",
      "quantity": 0.5,
      "unit": "kg",
      "unit_price": 44.0,
      "line_total": 22.0
    }
  ]
}
```

### Example Error Response (`404 Not Found`)

```json
{
  "detail": "Order not found"
}
```

---

## 5. `GET /api/dashboard/summary` *(Planned)*

**Responsibility:** Returns aggregated summary metrics calculated deterministically from confirmed orders in the database (for example, today's order count, total sales, and credit vs. paid totals).

### Example Response (`200 OK`)

```json
{
  "date": "2026-12-11",
  "total_orders": 1,
  "total_sales_amount": 139.0,
  "paid_amount": 0.0,
  "credit_amount": 139.0,
  "recent_orders_count": 1
}
```

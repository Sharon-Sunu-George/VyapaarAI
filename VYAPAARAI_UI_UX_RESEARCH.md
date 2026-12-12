# VyapaarAI — UI/UX Research Report

> **Research Scope:** Product & user analysis, competitive benchmarking (Khatabook, OkCredit, myBillBook, Vyapar, Rossum, Dext), three design directions, workflow specifications, design system guidelines, and current UI critique.  
> **Status:** Research-only deliverable for team review before final UI refinement.

---

## 1. Product & User Understanding

### 1.1 What VyapaarAI Actually Does Today
Based on the implemented codebase (`frontend/src/`, `backend/app/main.py`, `backend/app/schemas.py`, and `ml-adaption/`), VyapaarAI is a **human-in-the-loop order digitization and merchant memory assistant** for Indian *kirana* stores:

- **Input Capture:** Accepts informal typed/pasted WhatsApp orders (`POST /api/orders/extract`) or uploaded images of handwritten shopping lists/bills (`POST /api/orders/extract-image` via PaddleOCR/EasyOCR).
- **Multilingual Parsing:** Trained and prompted to understand English, Hinglish (e.g., *"udhar h"*, *"lal masoor"*, *"paise de diye"*), and Kannada transliterations (e.g., *"eradu pkt grm masala"*, *"onduvare kg"*, *"gpay madidini"*).
- **Merchant Memory:** Automatically resolves shop-specific product nicknames using exact and fuzzy matching (`rapidfuzz`) against SQLite (`GET /api/aliases`), and learns new aliases when the shopkeeper corrects an item name during review (`save_alias: true`).
- **Mandatory Human Verification:** Every extracted draft must be reviewed, edited (customer name, payment status `paid`/`pending`, notes, product names, quantities, units), and explicitly confirmed (`POST /api/orders/confirm`) before saving.
- **Order Ledger & Insights:** Stores confirmed orders (`GET /api/orders?search=...`) and computes summary counts (`GET /api/dashboard/insights`: `total_orders`, `pending_payments`, `learned_aliases_count`, `top_products`).

> **Important Scope Boundary:** The current backend (`OrderRead`, `OrderItemRead`) **does not** store item prices (`unit_price`), line totals, GST/tax rates, or send automated WhatsApp messages. The UI must be designed honestly around **order capture, human verification, order history, Udhaar status tracking, and Merchant Memory**, without faking unimplemented billing/accounting features.

### 1.2 Target User Profile: The Indian Kirana Shopkeeper
Field UX research on Indian *kirana* digitization highlights five realities that shape every design decision:

1. **High-Distraction Environment:** Shopkeepers operate in noisy, brightly lit 10×10 ft counters while simultaneously weighing loose items, answering customers, and checking WhatsApp on a smartphone.
2. **Low-to-Medium Tech Literacy:** Many shopkeepers are comfortable with WhatsApp, GPay/PhonePe, and YouTube, but are intimidated by accounting jargon (*"Accounts Receivable"*, *"Canonical Name"*, *"Confidence Score"*).
3. **Time Scarcity & One-Handed Mobile Use:** During rush hours, tasks must take 2–3 taps. Complex multi-step forms or tiny desktop-sized buttons fail on budget Android phones.
4. **Physical *Bahi-Khata* Mental Model:** Merchants think in terms of **Customer Name + Items + Paid vs. Udhaar**, not database schemas.
5. **No Tolerance for Tutorials:** If the main action (*"Take a new order"*) is not immediately obvious on launch, users abandon the tool.

---

## 2. Competitor Research & Real-World References

### 2.1 Khatabook & OkCredit (Indian *Udhaar-Jama* Ledgers)
- **References:** [OkCredit Official](https://okcredit.in/) | [Kirana UX Case Study (Medium)](https://medium.com/@design_ux) | [Digitizing Bahi-Khata (Astra Studio)](https://astrastudio.in/)
- **What They Do Well:**
  - **Zero-jargon language:** Replaces *"Debit/Credit"* with *"You Gave (Udhaar)"* and *"You Got (Paid)"*.
  - **2–3 tap entry:** Tap customer → enter value → confirm.
  - **Instant visual color psychology:** Warm red/amber for pending *Udhaar*, green for settled payments.
- **Information Organization & Navigation:** Top summary bar (`You will get` vs `You will give`), immediate search bar, and a flat customer list below. Minimal bottom tabs.
- **What to Learn:** Use plain, everyday retail terms (`Udhaar`, `Paid`, `Written as`), high-contrast status pills, and keep the primary action immediately reachable.
- **What to Avoid Copying:** Khatabook is *only* a money ledger—it has no multi-item order extraction or side-by-side OCR review, so its single-number keypad isn't enough for VyapaarAI's line-item verification.

### 2.2 myBillBook (Mobile-First Indian SMB Billing)
- **References:** [myBillBook](https://mybillbook.in/) | [User Feedback & Reviews (G2 / SoftwareAdvice / Reddit)](https://www.softwareadvice.com/)
- **What It Does Well:**
  - **Modern, approachable fintech feel:** Clean white surfaces, crisp borders, and clear primary CTAs optimized for smartphone thumb reach.
  - **Fast WhatsApp-to-record workflow:** Built for merchants who do business over WhatsApp.
- **Information Organization & Navigation:** Clean card summaries + prominent primary CTA (`Create Invoice`) + bottom/drawer navigation.
- **What to Learn:** Clean spacing, readable `16px` form inputs, and a calm, trustworthy light-mode palette.
- **What to Avoid Copying:** Promotional upgrade banners, paywall locks, and heavy SaaS settings menus that clutter the screen.

### 2.3 Vyapar (Desktop-Centric Indian Accounting Utility)
- **References:** [Vyapar App](https://vyaparapp.in/) | [Retail Counter UX Critique (Reddit)](https://www.reddit.com/)
- **What It Does Well:**
  - **High utility & familiar ledger tables:** Traditional shopkeepers using a Windows PC at the counter appreciate dense, scannable tables without decorative fluff.
- **User Pain Points Discovered:**
  - **Counter bottleneck:** Poor `Enter`-key / keyboard flow slows down fast billing; rigid item deletion rules frustrate users fixing mistakes.
  - **Overwhelming sidebar:** 9+ accounting modules (*Sale, Purchase, Expense, Cash & Bank, E-Way Bill, Reports...*) intimidate small kirana owners.
- **What to Learn:** Keep desktop tables crisp and scannable, and make fixing/deleting a wrong line item effortless (1 tap).
- **What to Avoid Copying:** Heavy 9-item ERP sidebars and premature automation that saves/sends records before the shopkeeper verifies them.

### 2.4 Rossum & Dext (AI Extraction & Human-in-the-Loop Review)
- **References:** [Rossum Validation UI](https://rossum.ai/) | [Dext Receipt Review](https://dext.com/)
- **What They Do Well:**
  - **50/50 Split-Screen Verification (Rossum):** Keeps the original raw document/image visible on the left while editing structured line items on the right, so the user never forgets what the customer actually wrote.
  - **Exception Highlighting:** Automatically flags uncertain fields in amber (`Needs Review`) so humans only check what the AI isn't sure about.
  - **Snap-and-Review Feed (Dext):** Mobile camera capture flows directly into a simple verification card.
- **What to Avoid Copying:** Enterprise AP complexity (bounding-box coordinates, tax-code trees, multi-page PO matching) that would overwhelm a kirana owner.

---

## 3. Useful UI/UX Patterns Discovered

1. **Action-First Landing:** Put the core daily job (*New Order* capture) right at the top, not buried behind empty analytics cards.
2. **Source-Beside-Draft Split View:** Never hide the original WhatsApp text or handwritten bill photo during review—shopkeepers need to cross-check OCR/AI mistakes visually.
3. **Exception-Driven Highlighting:** Visually separate uncertain AI items (`status === "ambiguous"` or missing quantity) with a soft amber left border + icon + `"Check qty/unit"` label, while keeping clear items calm and clean.
4. **Physical *Khata* Color & Label Mapping:** Pair `Paid` with muted green and `Udhaar` with warm amber/red everywhere—never rely on color alone (always include text + icon).
5. **No "AI Slop":** Real merchant tools avoid `✨` sparkle icons, purple gradients, glassmorphism, and empty decorative charts. They use crisp borders, clear labels, and tabular numbers.
6. **Thumb-Friendly Mobile Ergonomics:** `44px–48px` minimum tap targets, `16px` input font size (prevents mobile browser auto-zoom), and stacked item cards on `< 768px` instead of wide horizontal-scrolling tables.

---

## 4. Three Proposed Design Directions

### Direction A: "Digital Khata" (Simple Mobile-First Business App)
- **Concept:** Designed like Khatabook/OkCredit—a single-column, phone-first app stretched cleanly for larger screens.
- **Navigation:** 3-tab bottom bar on mobile, simple top pill bar on desktop (`New Order`, `Orders & Udhaar`, `Memory`).
- **Workflow:** Step-by-step wizard (Step 1: Paste/Photo → Step 2: Review Cards → Step 3: Saved).
- **Strengths:** Ultra-simple for low-tech shopkeepers on smartphones; zero intimidation; fastest to learn.
- **Weaknesses:** On a counter laptop/tablet, a wizard hides the original WhatsApp text/bill photo behind a "Back" step instead of showing source and draft side by side.

### Direction B: "Vyapari Desk" (Desktop-First Business Dashboard)
- **Concept:** Modeled after Vyapar/myBillBook web—a persistent left sidebar, top KPI bar, and dense ledger tables.
- **Navigation:** Fixed 6-item left sidebar (*Overview, Capture, Ledger, Memory, Udhaar, Settings*).
- **Workflow:** Data-dense tables for orders, aliases, and side-by-side review.
- **Strengths:** Familiar to PC-based accountants and hackathon/investor demos expecting a traditional SaaS dashboard.
- **Weaknesses:** Feels heavy for a small kirana owner; empty `0` KPI cards dominate the screen on day one; 6 nav items create unnecessary splitting (e.g., separating `Orders` and `Udhaar` when `Udhaar` is just a filter on orders).

### Direction C: "Hybrid Counter" (Mobile-First Simplicity + Desktop Split-Screen)
- **Concept:** Combines **Khatabook/myBillBook's 3-section mobile simplicity** with **Rossum/Dext's side-by-side verification workbench** on wider screens.
- **Navigation:**
  - **Mobile (`< 768px`):** Sticky 3-tab bottom bar (`New Order`, `Orders & Udhaar`, `Memory`) + compact 3-number top strip.
  - **Desktop (`≥ 768px`):** Clean single-row top header with the same 3 tabs—no heavy sidebar stealing horizontal space from the split-pane review.
- **Workflow:**
  - Opens directly on **New Order** (with a compact 1-row summary strip above it).
  - On mobile, review renders as clean **stacked item cards** with a collapsible `"Original message / photo"` drawer at the top.
  - On desktop/tablet (`≥ 1024px`), review automatically expands into a **2-column split screen** (Source Evidence pinned on the left, Editable Draft on the right).

---

## 5. Comparison of All Three Directions

| Criterion | Direction A: Digital Khata | Direction B: Vyapari Desk | Direction C: Hybrid Counter |
| :--- | :--- | :--- | :--- |
| **Ease of Use (Kirana Owner)** | ★★★★★ Very easy | ★★★☆☆ Moderate (feels like ERP) | ★★★★★ Very easy |
| **Visual Clarity** | ★★★★☆ Clean, single-column | ★★★☆☆ Dense, many boxes | ★★★★★ Focused & uncluttered |
| **Navigation Simplicity** | ★★★★★ 3 tabs | ★★☆☆☆ 6+ sidebar items | ★★★★★ 3 tabs |
| **Accessibility & Touch** | ★★★★★ Built for thumb reach | ★★★☆☆ Small table inputs | ★★★★★ 44px+ targets everywhere |
| **Desktop Review Efficiency** | ★★★☆☆ Source hidden in step | ★★★★☆ Good table space | ★★★★★ Side-by-side split pane |
| **Mobile Experience** | ★★★★★ Native-app feel | ★★☆☆☆ Cramped sidebar/tables | ★★★★★ Bottom nav + stacked cards |
| **Fit for Actual VyapaarAI Features** | ★★★★☆ Good | ★★☆☆☆ Overbuilt for current API | ★★★★★ Exact fit (no fake modules) |

---

## 6. Recommended Direction: **Direction C — "Hybrid Counter"**

**Why Direction C is the right choice for VyapaarAI:**
1. **Matches Real Kirana Behavior:** Shopkeepers capture WhatsApp orders and bill photos on their phone, but often review/manage their ledger on a counter tablet or laptop. Direction C excels on **both** without forcing a heavy enterprise sidebar.
2. **Honest to Current Backend Scope:** VyapaarAI has 3 real jobs today—**taking/verifying orders**, **tracking saved orders & Udhaar**, and **managing shop nicknames**. A 3-section architecture maps 1:1 to real functionality without inventing empty "Settings" or duplicate "Overview" pages.
3. **Maximizes the Core Feature:** Removing the left sidebar gives the **Side-by-Side AI Verification** screen full width on desktop (`lg:grid-cols-12`), making raw-text-to-item cross-checking effortless.

---

## 7. Proposed Information Architecture

```text
VyapaarAI
├── 1. New Order (Default Landing View)
│   ├── Compact Status Strip (Confirmed Orders | Pending Udhaar | Saved Nicknames)
│   ├── Order Capture Box (Paste/Type Text + 3 Samples | Upload Bill Photo)
│   └── Review & Confirm Workbench (Appears after extraction: Source Evidence + Editable Draft)
│
├── 2. Orders & Udhaar (Unified Ledger)
│   ├── Search Bar (by customer name or raw order text)
│   ├── Filter Pills (All | Udhaar | Paid)
│   └── Expandable Order List (Customer, Date, Item Count, Paid/Udhaar badge, Line Items)
│
└── 3. Memory (Shop Nicknames)
    ├── Plain-language explainer ("Nicknames saved when you fix an item name")
    ├── Search Bar
    └── Nickname List ("written term" → "Standard Item Name", usage count)
```

---

## 8. Screen-by-Screen UX Recommendations

### 8.1 Dashboard / Home (Integrated into *New Order*)
- **Visible Info:** Compact 3-stat strip (`Confirmed Orders`, `Pending Udhaar`, `Saved Nicknames`) + immediate **New Order** capture box.
- **Primary Action:** Paste text or upload a bill photo.
- **Secondary Info:** Clicking `Pending Udhaar` jumps straight to the `Udhaar` filter in **Orders & Udhaar**.
- **Empty State:** When stats are `0`, keep them compact (one slim row) so the user isn't staring at giant empty boxes.

### 8.2 Capture New Order *(Core Feature)*
- **Visible Info:** Mode toggle (`Type / Paste Order` vs `Bill Photo`), 3 quick sample chips (*Hinglish Udhaar*, *Kannada Mix*, *Ambiguous List*), spacious `16px` textarea or drag/camera photo dropzone.
- **Primary Action:** `Extract Order` (or `Read Bill Photo`).
- **Minimizing Steps:** Clicking a sample chip fills the text and immediately runs extraction (1 tap instead of 2).
- **Loading State:** Clear, honest progress text (`"Reading handwriting…"` / `"Organizing items…"`).

### 8.3 Review AI-Extracted Order *(Core Feature)*
- **Visible Info:**
  - **Source Evidence (Left on Desktop / Collapsible Top on Mobile):** Exact raw text or uploaded bill photo + OCR text.
  - **Editable Draft (Right on Desktop / Main Stack on Mobile):** Customer name, `Paid` vs `Udhaar` toggle buttons, optional notes, and editable item rows.
- **AI vs. Confirmed Distinction:**
  - Show `"Written as: <raw_term>"` below each product input so the shopkeeper sees what the AI read.
  - Highlight `ambiguous` or missing-quantity items with an **amber left border + `"Check qty/unit"` badge**.
  - Show a **green/teal `"From Memory"` badge** when Merchant Memory auto-matched a nickname, and a clear `"Will save nickname"` note when the user edits a product name.
- **Primary Action:** `Confirm & Save Order` (green button, pinned at bottom).
- **Secondary Actions:** `+ Add Item`, `Delete Item` (`44×44px` tap target), `Discard Draft` (with confirmation dialog).

### 8.4 Order Ledger (*Orders & Udhaar*)
- **Visible Info:** Order `#ID`, Customer Name, Date, Source icon (Text vs Photo), Item count, and `Paid` (green) or `Udhaar` (amber) pill. Expanding an order reveals all verified items and the original raw message.
- **Primary Action:** Search by customer/text or filter by `All` / `Udhaar` / `Paid`.
- **Empty State:** `"No orders saved yet. Capture your first order in New Order."` (or `"No Udhaar orders pending"` when filtered).

### 8.5 Merchant Memory (*Memory*)
- **Visible Info:** Plain-language list of `"what customer wrote"` → `"saved item name"`, plus usage count (`3×`) and last used time.
- **Empty State:** `"No saved nicknames yet. When you fix an item name while reviewing an order, VyapaarAI remembers it here."`

### 8.6 Udhaar Management
- **UX Recommendation:** Rather than a separate isolated screen that duplicates the order table, **Udhaar** is best served as a **1-tap filter (`Udhaar`) inside `Orders & Udhaar`** (and linked directly from the `Pending Udhaar` stat pill). This keeps navigation to 3 tabs while making all pending credit orders 1 tap away.

---

## 9. Suggested Design System

| Element | Recommendation | Rationale |
| :--- | :--- | :--- |
| **Canvas & Surface** | Warm off-white `#F7F8F5` canvas, pure white `#FFFFFF` cards, `#E7EBE6` 1px borders | High legibility under bright shop tube-lights; avoids harsh pure-white glare |
| **Primary Brand Color** | Deep Forest Green `#176B45` (hover `#105638`) | Trustworthy, grounded in Indian commerce, distinct from generic SaaS blue/purple |
| **Semantic Status** | Paid: `#15803D` on `#DCFCE7` • Udhaar/Review: `#B45309` on `#FEF3C7` • Error: `#DC2626` | Matches physical *khata* cues; always paired with an icon + text label |
| **Typography** | `Figtree` (headings) + `Noto Sans` (body/transliterations) + `JetBrains Mono` (`tabular-nums` for quantities/IDs) | Clean Indic/Latin readability and aligned numeric columns |
| **Spacing & Radii** | `16px–20px` card padding, `8px–12px` radius, subtle `1px` borders instead of heavy shadows | Crisp, calm, non-bloated surface craft |
| **Buttons & Inputs** | `min-h-[44px]` touch targets; `16px` (`1rem`) input font size | Prevents accidental taps and mobile iOS/Android auto-zoom |
| **Icons** | Functional Lucide icons (`FileText`, `Camera`, `Clock`, `CheckCircle2`, `AlertTriangle`) | Zero `✨` sparkle icons or decorative illustrations |

---

## 10. Desktop & Mobile Considerations

- **Responsive Breakpoint Strategy:**
  - **Mobile (`375px–767px`):** Sticky 3-tab bottom bar (`56px` height), single-column capture, and **stacked line-item cards** for review (no horizontal-scrolling 7-column tables).
  - **Tablet & Desktop (`≥ 768px` / `≥ 1024px`):** Single-row top header navigation + **50/50 or 5/7 Split-Pane Verification** with sticky Source Evidence on the left.
- **Intermittent Connectivity Handling:** If the backend is unreachable, show a **single, calm, non-duplicated status banner** with a `Retry` button instead of repeated `"Failed to fetch Failed to fetch"` messages.

---

## 11. Problems in Our Current Interface & Research-Backed Solutions

| Current Issue Observed in `frontend/src/` | Why It Hurts Kirana Shopkeepers | Research-Backed Fix |
| :--- | :--- | :--- |
| **Technical/corporate jargon** (*"Canonical Product"*, *"Source Evidence"*, *"Structured Extraction"*) | Non-technical shopkeepers don't think in ML/database terms | Use everyday retail words: *"Saved Item Name"*, *"Original Order"*, *"Written as"* |
| **Over-expanded 6-tab sidebar** (in earlier iteration) vs **3-tab flow** | Splits related tasks (`Order Ledger` vs `Udhaar`) and wastes screen width on mobile/tablets | Consolidate into **3 clear sections**: `New Order`, `Orders & Udhaar`, `Memory` |
| **Backend offline error** when `localhost:8000` isn't running | Shows a red alert banner that can feel alarming to non-technical users | Keep error text calm, single-line, and include a clear `Retry` button |
| **No price/amount fields in backend `OrderRead`** | Users expecting a rupee total (`₹`) won't see one yet | Be transparent—display item counts, quantities, and `Paid`/`Udhaar` status cleanly without faking `₹0` totals |
| **Duplicate `<img>` warnings / raw OCR text** | Uploaded handwritten bill photos need clear preview & zoom on both mobile and desktop | Keep bill photo + OCR text paired cleanly above/beside the editable items |

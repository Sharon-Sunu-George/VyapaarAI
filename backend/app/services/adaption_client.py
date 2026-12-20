import base64
import json
import logging
import os
import re
from typing import Optional

import httpx
from adaption import Adaption
from dotenv import load_dotenv
from pydantic import BaseModel, Field, ValidationError

load_dotenv()

logger = logging.getLogger(__name__)

_client: Optional[Adaption] = None


def get_adaption_client() -> Optional[Adaption]:
    global _client
    api_key = os.getenv("ADAPTION_API_KEY", "").strip()
    if not api_key or api_key == "pt_live_your_key_here":
        return None
    if _client is None:
        _client = Adaption(api_key=api_key, timeout=10.0, max_retries=0)
    return _client


async def is_custom_model_live() -> bool:
    """Ping the Kaggle/ngrok hosted custom model endpoint to check if it is live."""
    custom_url = os.getenv("CUSTOM_MODEL_URL", "").strip()
    if not custom_url:
        return False
    from urllib.parse import urlsplit

    parts = urlsplit(custom_url)
    if not parts.scheme or not parts.netloc:
        return False
    base_url = f"{parts.scheme}://{parts.netloc}"
    headers = {"ngrok-skip-browser-warning": "true"}
    try:
        async with httpx.AsyncClient(timeout=2.5, headers=headers) as client:
            resp = await client.get(f"{base_url}/health")
            if resp.headers.get("ngrok-error-code"):
                return False
            if resp.status_code < 400:
                return True
            if resp.status_code == 404:
                # Server may be live without a /health route; try root.
                root_resp = await client.get(base_url)
                if root_resp.headers.get("ngrok-error-code"):
                    return False
                return root_resp.status_code < 400
            return False
    except Exception:
        return False


class ExtractedRawItem(BaseModel):
    raw_name: str = Field(min_length=1)
    quantity: float = Field(default=1.0, gt=0)
    unit: str = Field(default="piece")


INSTRUCTIONS = """You extract grocery orders for Indian kirana stores.
Return ONLY a strict JSON array of objects, with no extra text or explanation.
Each object must have exactly these keys:
- "raw_name": string (product name, e.g. "chini", "amul butter 100g", "maggi")
- "quantity": number (float, default 1.0 if not specified)
- "unit": string, exactly one of: "kg", "g", "L", "ml", "packet", "piece", "dozen", "bori", "peti"

Rules:
1. A pack or size modifier belongs to the product, so keep it inside "raw_name" exactly as written:
   "1 amul butter 100g" -> {"raw_name": "amul butter 100g", "quantity": 1.0, "unit": "packet"}.
   A size such as "100g", "500 ml" or "1L" is part of the pack name, and is NEVER the quantity or the unit.
2. Only a count or measure written BEFORE the product name is the quantity:
   "2kg chini" -> {"raw_name": "chini", "quantity": 2.0, "unit": "kg"}.
3. Use singular unit names: "packet" never "packets", "piece" never "pieces", "dozen" never "dozens".
4. Never invent a size or a unit that is not in the text; default to 1.0 and "piece".

Understand English, Hinglish, and Kannada transliterations (e.g. "eradu pkt" = 2 packet, "onduvare kg" = 1.5 kg).
Example output:
[{"raw_name": "chini", "quantity": 2.0, "unit": "kg"}, {"raw_name": "amul butter 100g", "quantity": 1.0, "unit": "packet"}, {"raw_name": "maggi", "quantity": 5.0, "unit": "packet"}]
"""

# Canonical unit vocabulary, matching _regex_fallback_parse and the inventory model.
_UNIT_ALIASES = {
    "kg": "kg",
    "kgs": "kg",
    "kilo": "kg",
    "kilos": "kg",
    "kilogram": "kg",
    "kilograms": "kg",
    "g": "g",
    "gm": "g",
    "gms": "g",
    "gram": "g",
    "grams": "g",
    "l": "L",
    "lt": "L",
    "ltr": "L",
    "ltrs": "L",
    "litre": "L",
    "litres": "L",
    "liter": "L",
    "liters": "L",
    "ml": "ml",
    "mls": "ml",
    "millilitre": "ml",
    "millilitres": "ml",
    "milliliter": "ml",
    "milliliters": "ml",
    "packet": "packet",
    "packets": "packet",
    "pkt": "packet",
    "pkts": "packet",
    "pack": "packet",
    "packs": "packet",
    "pouch": "packet",
    "pouches": "packet",
    "sachet": "packet",
    "sachets": "packet",
    "piece": "piece",
    "pieces": "piece",
    "pc": "piece",
    "pcs": "piece",
    "nos": "piece",
    "no": "piece",
    "unit": "piece",
    "units": "piece",
    "each": "piece",
    "dozen": "dozen",
    "dozens": "dozen",
    "dzn": "dozen",
    "bori": "bori",
    "boris": "bori",
    "bag": "bori",
    "bags": "bori",
    "peti": "peti",
    "petis": "peti",
    "box": "peti",
    "boxes": "peti",
    "crate": "peti",
    "crates": "peti",
}

# Units that describe a bulk measure. Seeing one of these on an item that also carries a pack
# size ("amul butter 100g") means the model mistook the pack size for the order unit.
_BULK_UNITS = {"kg", "g", "L", "ml"}

_SIZE_TOKEN_RE = re.compile(
    r"(?<![A-Za-z0-9.])(\d+(?:\.\d+)?)\s*"
    r"(kilograms|kilogram|kilos|kilo|kgs|kg|grams|gram|gms|gm|g|"
    r"millilitres|milliliters|millilitre|milliliter|mls|ml|"
    r"litres|liters|litre|liter|ltrs|ltr|lt|l)\b",
    re.IGNORECASE,
)


def _normalize_unit(raw_unit: str) -> str:
    """Map any unit spelling onto the canonical vocabulary used elsewhere in the codebase."""
    key = re.sub(r"[^a-z]", "", str(raw_unit).strip().lower())
    if not key:
        return "piece"
    return _UNIT_ALIASES.get(key, key)


def _compact(text: str) -> str:
    return re.sub(r"\s+", "", text).lower()


def _canonical_size_token(quantity_text: str, unit_text: str) -> str:
    """Render a pack size the way a kirana price list writes it: 100g, 500ml, 1L, 2kg."""
    unit = _normalize_unit(unit_text)
    try:
        quantity_text = f"{float(quantity_text):g}"
    except ValueError:
        pass
    return f"{quantity_text}{unit}" if unit in _BULK_UNITS else f"{quantity_text} {unit}"


def _find_size_token(raw_text: str, raw_name: str) -> Optional[str]:
    """
    Return the pack size written directly after raw_name in the original text, if any.

    Only the same comma/semicolon/newline delimited chunk is searched, so a size belonging to
    the next item is never borrowed, and a size written BEFORE the name ("2kg chini") is never
    mistaken for a pack size.
    """
    if not raw_text or not raw_name:
        return None
    haystack = raw_text.lower()
    needle = re.sub(r"\s+", " ", raw_name.lower()).strip()
    if not needle:
        return None
    index = haystack.find(needle)
    if index == -1:
        return None
    tail = re.split(r"[,\n;]", raw_text[index + len(needle):], maxsplit=1)[0].strip()
    match = _SIZE_TOKEN_RE.match(tail)
    if not match:
        return None
    return _canonical_size_token(match.group(1), match.group(2))


def _strip_code_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _regex_fallback_parse(raw_text: str) -> list[dict]:
    """Deterministic fallback parser for offline/demo resilience."""
    # Strip trailing customer/payment notes after '-' if present
    main_part = raw_text.split(" - ")[0]
    if ":" in main_part:
        main_part = main_part.split(":", 1)[1]

    chunks = [c.strip() for c in re.split(r"[,\n;]+", main_part) if c.strip()]
    results: list[dict] = []

    qty_unit_re = re.compile(
        r"^(\d+(?:\.\d+)?)\s*(kg|kilo|gm|g|gram|ml|l|ltr|litre|packet|pkt|piece|pcs|pc|dozen|bori|peti)?\s+(.+)$",
        re.IGNORECASE,
    )

    unit_map = {
        "kilo": "kg",
        "gm": "g",
        "gram": "g",
        "ltr": "L",
        "litre": "L",
        "l": "L",
        "pkt": "packet",
        "pcs": "piece",
        "pc": "piece",
    }

    for chunk in chunks:
        m = qty_unit_re.match(chunk)
        if m:
            qty = float(m.group(1))
            raw_unit = (m.group(2) or "piece").lower()
            unit = unit_map.get(raw_unit, raw_unit)
            name = m.group(3).strip()
            results.append({"raw_name": name, "quantity": qty, "unit": unit})
        else:
            results.append({"raw_name": chunk, "quantity": 1.0, "unit": "piece"})

    return results or [{"raw_name": raw_text.strip()[:80], "quantity": 1.0, "unit": "piece"}]


def _parse_model_output(output_text: str, raw_text: str = "") -> list[dict]:
    cleaned = _strip_code_fences(output_text)
    parsed = json.loads(cleaned)
    if isinstance(parsed, dict) and isinstance(parsed.get("items"), list):
        parsed = parsed["items"]
    if not isinstance(parsed, list):
        raise ValueError("Model response JSON is not a list")

    normalized: list[dict] = []
    for item in parsed:
        if not isinstance(item, dict):
            continue
        raw_name = re.sub(
            r"\s+",
            " ",
            str(
                item.get("raw_name")
                or item.get("raw_term")
                or item.get("product_name")
                or ""
            ),
        ).strip()
        qty = item.get("quantity")
        unit = _normalize_unit(item.get("unit") or "piece")

        # Models routinely read a pack size as the order quantity: "1 amul butter 100g" comes
        # back as quantity 1.0 "kg". Put the size back into the product name and count the
        # item as one pack, so the size is neither lost nor multiplied by 1000.
        size_token = _find_size_token(raw_text, raw_name)
        if size_token:
            if _compact(size_token) not in _compact(raw_name):
                raw_name = f"{raw_name} {size_token}"
            if unit in _BULK_UNITS:
                qty = 1.0
                unit = "packet"

        normalized.append(
            ExtractedRawItem.model_validate(
                {
                    "raw_name": raw_name,
                    "quantity": float(qty) if qty is not None else 1.0,
                    "unit": unit,
                }
            ).model_dump()
        )
    if not normalized:
        raise ValueError("No valid items in model output")
    return normalized


def extract_order_with_adaption(raw_text: str) -> tuple[list[dict], str]:
    """
    Returns (items, source) where source is 'custom_model', 'adaption', or 'fallback'.
    """
    custom_url = os.getenv("CUSTOM_MODEL_URL", "").strip()
    if custom_url:
        try:
            resp = httpx.post(
                custom_url,
                json={"raw_text": raw_text},
                headers={"ngrok-skip-browser-warning": "true"},
                timeout=45.0,
            )
            resp.raise_for_status()
            output_text = resp.json()["output_text"]
            return _parse_model_output(output_text, raw_text), "custom_model"
        except (Exception, ValidationError) as exc:
            logger.warning(
                "CUSTOM_MODEL_URL extraction failed (%s); falling back to Adaption SDK.",
                exc,
            )

    client = get_adaption_client()
    model = os.getenv("ADAPTION_MODEL", "").strip()

    if client is not None and model and model != "stack:your-stack-slug":
        try:
            response = client.responses.create(
                model=model,
                instructions=INSTRUCTIONS,
                input=raw_text,
            )
            output_text = getattr(response, "output_text", None) or str(response)
            return _parse_model_output(output_text, raw_text), "adaption"
        except (Exception, ValidationError) as exc:
            logger.warning("Adaption API extraction failed (%s); falling back to Gemini.", exc)
    else:
        logger.warning("ADAPTION_API_KEY or ADAPTION_MODEL not configured; falling back to Gemini.")

    gemini_items = extract_text_with_gemini(raw_text)
    if gemini_items is not None:
        return gemini_items, "gemini"

    return _regex_fallback_parse(raw_text), "fallback"


def extract_text_with_gemini(raw_text: str) -> Optional[list[dict]]:
    """Uses Gemini 2.5 Flash to extract kirana order items when Adaption is unavailable."""
    gemini_key = (os.getenv("GEMINI_API_KEY") or os.getenv("gemini_api_key") or "").strip()
    if not gemini_key:
        logger.warning("GEMINI_API_KEY not configured; using regex fallback.")
        return None

    prompt = f"{INSTRUCTIONS}\n\nCustomer order:\n{raw_text}"
    models = [
        m.strip()
        for m in (
            os.getenv("GEMINI_MODEL", ""),
            "gemini-3-flash-preview",
            "gemini-3.5-flash-lite",
            "gemini-3.8-flash",
            "gemini-flash-latest",
        )
        if m and m.strip()
    ]
    for model_name in models:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
            resp = httpx.post(
                url,
                headers={"x-goog-api-key": gemini_key},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {
                        "temperature": 0.1,
                        "responseMimeType": "application/json",
                    },
                },
                timeout=20.0,
            )
            resp.raise_for_status()
            output_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
            return _parse_model_output(output_text, raw_text)
        except (Exception, ValidationError) as exc:
            logger.warning("Gemini (%s) text extraction failed (%s).", model_name, exc)
    return None


def extract_image_with_gemini(
    file_bytes: bytes, mime_type: str = "image/jpeg"
) -> tuple[str, list[dict], str]:
    """
    Uses Gemini Vision to read a handwritten bill/parchi image and extract items.
    Returns (extracted_text, items, source).
    """
    gemini_key = (os.getenv("GEMINI_API_KEY") or os.getenv("gemini_api_key") or "").strip()
    if not gemini_key:
        logger.warning("GEMINI_API_KEY not configured; cannot run Gemini Vision.")
        return "Image uploaded (Gemini API key not configured)", _regex_fallback_parse("1 item"), "fallback"

    b64 = base64.b64encode(file_bytes).decode("utf-8")
    prompt = (
        "Read this handwritten Indian kirana shopping list or bill image.\n"
        "Return ONLY a JSON object with two keys:\n"
        '1. "extracted_text": string (the raw text transcribed from the image)\n'
        '2. "items": array of {"raw_name": string, "quantity": number, "unit": string}\n'
    )
    models = [
        m.strip()
        for m in (
            os.getenv("GEMINI_MODEL", ""),
            "gemini-3-flash-preview",
            "gemini-3.5-flash-lite",
            "gemini-3.8-flash",
            "gemini-flash-latest",
        )
        if m and m.strip()
    ]
    last_exc: Optional[Exception] = None
    for model_name in models:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
            resp = httpx.post(
                url,
                headers={"x-goog-api-key": gemini_key},
                json={
                    "contents": [
                        {
                            "parts": [
                                {"text": prompt},
                                {"inline_data": {"mime_type": mime_type, "data": b64}},
                            ]
                        }
                    ],
                    "generationConfig": {
                        "temperature": 0.1,
                        "responseMimeType": "application/json",
                    },
                },
                timeout=30.0,
            )
            resp.raise_for_status()
            output_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
            cleaned = _strip_code_fences(output_text)
            data = json.loads(cleaned)
            extracted_text = str(data.get("extracted_text") or "").strip() or "Handwritten bill"
            items = _parse_model_output(json.dumps(data.get("items", [])), extracted_text)
            return extracted_text, items, "gemini_vision"
        except (Exception, ValidationError) as exc:
            last_exc = exc
            logger.warning("Gemini Vision (%s) failed (%s).", model_name, exc)
    logger.warning("Gemini Vision failed across all models (%s); using fallback.", last_exc)
    return "Could not read image clearly", _regex_fallback_parse("1 item"), "fallback"

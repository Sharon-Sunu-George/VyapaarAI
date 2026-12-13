import json
import logging
import os
import re
from typing import Optional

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
        _client = Adaption(api_key=api_key)
    return _client


class ExtractedRawItem(BaseModel):
    raw_name: str = Field(min_length=1)
    quantity: float = Field(default=1.0, gt=0)
    unit: str = Field(default="piece")


INSTRUCTIONS = """You extract grocery orders for Indian kirana stores.
Return ONLY a strict JSON array of objects, with no extra text or explanation.
Each object must have exactly these keys:
- "raw_name": string (product name, e.g. "chini", "amul butter 100g", "maggi")
- "quantity": number (float, default 1.0 if not specified)
- "unit": string (e.g. "kg", "g", "L", "ml", "packet", "piece", "dozen", "bori", "peti")

Understand English, Hinglish, and Kannada transliterations (e.g. "eradu pkt" = 2 packet, "onduvare kg" = 1.5 kg).
Example output:
[{"raw_name": "chini", "quantity": 2.0, "unit": "kg"}, {"raw_name": "amul butter 100g", "quantity": 1.0, "unit": "packet"}]
"""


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


def extract_order_with_adaption(raw_text: str) -> tuple[list[dict], str]:
    """
    Returns (items, source) where source is 'adaption' or 'fallback'.
    """
    client = get_adaption_client()
    model = os.getenv("ADAPTION_MODEL", "").strip()

    if client is None or not model or model == "stack:your-stack-slug":
        logger.warning(
            "ADAPTION_API_KEY or ADAPTION_MODEL not configured; using regex fallback."
        )
        return _regex_fallback_parse(raw_text), "fallback"

    try:
        response = client.responses.create(
            model=model,
            instructions=INSTRUCTIONS,
            input=raw_text,
        )
        output_text = getattr(response, "output_text", None) or str(response)
        cleaned = _strip_code_fences(output_text)
        parsed = json.loads(cleaned)
        if not isinstance(parsed, list):
            raise ValueError("Adaption response JSON is not a list")
        validated = [ExtractedRawItem.model_validate(item).model_dump() for item in parsed]
        return validated, "adaption"
    except (Exception, ValidationError) as exc:
        logger.warning("Adaption API extraction failed (%s); using regex fallback.", exc)
        return _regex_fallback_parse(raw_text), "fallback"

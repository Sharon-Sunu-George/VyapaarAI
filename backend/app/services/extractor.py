import io
import json
import os
import re
from typing import Any

import httpx

LLM_BASE_URL = os.getenv("LLM_BASE_URL", "").strip()
LLM_API_KEY = os.getenv("LLM_API_KEY", "ollama").strip()
LLM_MODEL = os.getenv("LLM_MODEL", "llama3.2").strip()

UNIT_ALIASES = {
    "kg": "kg",
    "kilo": "kg",
    "kgs": "kg",
    "g": "g",
    "gm": "g",
    "gms": "g",
    "gram": "g",
    "grams": "g",
    "l": "L",
    "ltr": "L",
    "litre": "L",
    "liter": "L",
    "ml": "ml",
    "pcs": "pcs",
    "pc": "pcs",
    "piece": "pcs",
    "pieces": "pcs",
    "pkt": "pkt",
    "pkts": "pkt",
    "packet": "pkt",
    "packets": "pkt",
    "pack": "pkt",
    "box": "box",
    "dozen": "dozen",
    "dz": "dozen",
    "bottle": "btl",
    "btl": "btl",
}


def extract_text_from_image_bytes(file_bytes: bytes) -> str:
    """Run OCR on uploaded parchi image using Gemini Vision first, then pytesseract fallback."""
    try:
        from app.services.adaption_client import extract_image_with_gemini

        extracted_text, _, source = extract_image_with_gemini(file_bytes)
        if source == "gemini_vision" and extracted_text.strip():
            return extracted_text.strip()
    except Exception:
        pass

    try:
        from PIL import Image
        import pytesseract
    except ImportError as exc:
        raise RuntimeError(
            "OCR dependencies (Pillow / pytesseract) are not installed."
        ) from exc

    try:
        image = Image.open(io.BytesIO(file_bytes))
        text = pytesseract.image_to_string(image, lang="eng")
        return text.strip()
    except Exception as exc:
        raise RuntimeError(
            f"OCR failed (ensure Tesseract binary is installed): {exc}"
        ) from exc


def normalize_hinglish(text: str) -> str:
    """Normalize common Hinglish/kirana shorthand while preserving line breaks."""
    cleaned = text.replace("\r\n", "\n").replace(";", "\n")
    cleaned = re.sub(r"[•●▪\-–—]+", " ", cleaned)
    cleaned = re.sub(r"[ \t]+", " ", cleaned)
    cleaned = re.sub(r"\n{2,}", "\n", cleaned).strip()
    return cleaned


def _parse_with_heuristics(raw_text: str) -> list[dict[str, Any]]:
    """Graceful offline Hinglish/kirana order parser."""
    # Split on newlines or commas
    segments = [s.strip() for s in re.split(r"[\n,]+", raw_text) if s.strip()]
    parsed: list[dict[str, Any]] = []

    for seg in segments:
        # Skip obvious greeting/header lines
        lower_seg = seg.lower()
        if any(
            lower_seg.startswith(prefix)
            for prefix in ("hi ", "hello", "bhaiya", "please send", "order:", "bill")
        ) and not re.search(r"\d", seg):
            continue

        qty = 1.0
        unit = "pcs"
        raw_name = seg

        # Pattern 1: Leading qty + optional unit, e.g. "2kg chini", "1.5 L doodh", "5 maggi"
        m_lead = re.match(
            r"^\s*(\d+(?:\.\d+)?)\s*(kg|kilo|kgs|g|gm|gms|gram|grams|l|ltr|litre|liter|ml|pcs|pc|piece|pieces|pkt|pkts|packet|packets|pack|box|dozen|dz|bottle|btl)?\b\s*(?:of\s+)?(.+)$",
            seg,
            re.IGNORECASE,
        )
        if m_lead:
            qty = float(m_lead.group(1))
            raw_unit = (m_lead.group(2) or "").lower()
            unit = UNIT_ALIASES.get(raw_unit, "pcs")
            raw_name = m_lead.group(3).strip()
        else:
            # Pattern 2: Trailing qty/unit, e.g. "ashirwad atta 5kg", "choti gold 2 pkt", "maggi x 4"
            m_trail = re.match(
                r"^(.+?)\s*(?:x|\*)?\s*(\d+(?:\.\d+)?)\s*(kg|kilo|kgs|g|gm|gms|gram|grams|l|ltr|litre|liter|ml|pcs|pc|piece|pieces|pkt|pkts|packet|packets|pack|box|dozen|dz|bottle|btl)?\s*$",
                seg,
                re.IGNORECASE,
            )
            if m_trail:
                raw_name = m_trail.group(1).strip()
                qty = float(m_trail.group(2))
                raw_unit = (m_trail.group(3) or "").lower()
                unit = UNIT_ALIASES.get(raw_unit, "pcs")

        parsed.append(
            {
                "raw_text": seg,
                "raw_name": raw_name.strip(" -:"),
                "qty": qty if qty > 0 else 1.0,
                "unit": unit,
            }
        )

    return parsed


async def parse_order_text(raw_text: str) -> list[dict[str, Any]]:
    """Parse raw Hinglish/regional order text into structured line items.

    Uses CUSTOM_MODEL_URL -> Adaption SDK -> Gemini -> local offline Hinglish parser.
    """
    try:
        from app.services.adaption_client import extract_order_with_adaption

        items, source = extract_order_with_adaption(raw_text)
        if items and source in ("custom_model", "adaption", "gemini"):
            return [
                {
                    "raw_text": it["raw_name"],
                    "raw_name": it["raw_name"],
                    "qty": float(it.get("quantity", 1.0)),
                    "unit": UNIT_ALIASES.get(
                        str(it.get("unit", "pcs")).lower(),
                        str(it.get("unit", "pcs")),
                    ),
                }
                for it in items
            ]
    except Exception:
        pass

    if LLM_BASE_URL:
        try:
            prompt = (
                "Extract kirana store order line items from the following Hinglish/English text. "
                "Return ONLY a JSON array of objects with keys: raw_text, raw_name, qty (number), unit (string). "
                f"Text:\n{raw_text}"
            )
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.post(
                    f"{LLM_BASE_URL.rstrip('/')}/chat/completions",
                    headers={"Authorization": f"Bearer {LLM_API_KEY}"},
                    json={
                        "model": LLM_MODEL,
                        "messages": [
                            {
                                "role": "system",
                                "content": "You are a strict JSON parser for Indian kirana orders.",
                            },
                            {"role": "user", "content": prompt},
                        ],
                        "temperature": 0.1,
                    },
                )
                resp.raise_for_status()
                content = resp.json()["choices"][0]["message"]["content"]
                # Extract JSON array from response
                match = re.search(r"\[.*\]", content, re.DOTALL)
                if match:
                    items = json.loads(match.group(0))
                    if isinstance(items, list) and items:
                        return [
                            {
                                "raw_text": str(it.get("raw_text") or it.get("raw_name") or ""),
                                "raw_name": str(it.get("raw_name") or it.get("raw_text") or ""),
                                "qty": float(it.get("qty") or 1.0),
                                "unit": UNIT_ALIASES.get(
                                    str(it.get("unit") or "pcs").lower(), "pcs"
                                ),
                            }
                            for it in items
                        ]
        except Exception:
            # Graceful fallback to offline parser
            pass

    return _parse_with_heuristics(raw_text)

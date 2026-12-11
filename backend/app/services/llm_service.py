import os

import httpx
from dotenv import load_dotenv
from fastapi import HTTPException
from pydantic import ValidationError

from app.schemas import ExtractionResult


load_dotenv()

LLM_BASE_URL = os.getenv("LLM_BASE_URL", "http://localhost:11434/api/chat")
LLM_MODEL = os.getenv("LLM_MODEL", "qwen2.5-coder:3b")
LLM_API_KEY = os.getenv("LLM_API_KEY")

SYSTEM_PROMPT = """You extract grocery orders for Indian kirana stores.
Return only JSON matching the supplied ExtractionResult JSON schema.
Understand informal English and Hinglish, preserve each item's original raw_term,
and normalize units to kg, g, L, ml, packet, piece, or dozen where applicable.
Set payment_status to paid for hints such as paid or gpay, pending for udhaar or
baaki, and unknown when there is no payment hint.
Do not guess vague products or missing quantities/units: mark those items
ambiguous. Use null for unknown quantities, units, customer names, and notes.
"""


async def extract_order(raw_text: str) -> ExtractionResult:
    headers = {}
    if LLM_API_KEY:
        headers["Authorization"] = f"Bearer {LLM_API_KEY}"

    payload = {
        "model": LLM_MODEL,
        "stream": False,
        "format": ExtractionResult.model_json_schema(),
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": raw_text},
        ],
    }

    try:
        async with httpx.AsyncClient(timeout=90.0) as client:
            response = await client.post(LLM_BASE_URL, json=payload, headers=headers)
            response.raise_for_status()
            content = response.json()["message"]["content"]
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Could not get an extraction from the configured LLM: {exc}",
        ) from exc
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=502,
            detail="The configured LLM returned an invalid response envelope.",
        ) from exc

    try:
        return ExtractionResult.model_validate_json(content)
    except (TypeError, ValidationError, ValueError) as exc:
        raise HTTPException(
            status_code=502,
            detail="The configured LLM returned JSON that does not match ExtractionResult.",
        ) from exc

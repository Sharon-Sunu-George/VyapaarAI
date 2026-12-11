# Backend

The VyapaarAI backend provides the FastAPI order API, SQLite persistence, and
merchant product-alias memory.

## Run locally

From this directory, create and activate a virtual environment, then install
the dependencies:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload
```

The API is available at `http://localhost:8000`, with interactive
documentation at `http://localhost:8000/docs`. Extraction requires an
Ollama-compatible chat endpoint; configure `LLM_BASE_URL`, `LLM_MODEL`, and
optionally `LLM_API_KEY` in `.env`.

Image OCR is optional. Install Pillow, numpy, and either PaddleOCR or EasyOCR
to enable it. The SQLite database is created as `vyapaar.db` in this directory
when the app starts.

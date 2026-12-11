# VyapaarAI
AI powered business assistant for neighbourhood retailers, turning informal orders into organized business records.

## Backend

The FastAPI backend stores confirmed orders and merchant aliases in
`backend/vyapaar.db`. Extraction requires an Ollama-compatible chat endpoint;
configure it in `backend/.env` using `backend/.env.example`. The default model
endpoint is `http://localhost:11434/api/chat`.

In PowerShell, install and start the backend with:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload
```

The API is available at `http://localhost:8000` and its interactive
documentation at `http://localhost:8000/docs`. Image OCR is optional; install
Pillow, numpy, and either PaddleOCR or EasyOCR to enable it.

# Frontend

The Next.js App Router frontend provides text/image order extraction, editable
order confirmation, dashboard insights, searchable order history, and learned
aliases. Data is fetched from the FastAPI service; the frontend contains no demo
records.

## Setup

Install dependencies with `npm install`. Optionally set `NEXT_PUBLIC_API_URL`
to the backend origin; it defaults to `http://localhost:8000`.

Run the app with `npm run dev`. The backend must be available at the configured
URL for extraction and read queries.

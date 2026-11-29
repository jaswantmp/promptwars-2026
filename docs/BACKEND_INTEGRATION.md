# OfferGuard AI — Backend Integration Guide

This document describes the FastAPI REST API contracts and how the React + Vite frontend (`frontend/src/lib/api.ts` and `DemoStore.tsx`) maps to them.

## 1. Base URL & Environment Variables

- **Local Backend URL:** `http://localhost:8000` (Swagger UI at `http://localhost:8000/docs`)
- **Frontend Vite Proxy (`frontend/vite.config.ts`):** Proxies `/api/*` requests to `http://localhost:8001` by default; for port `8000`, set `VITE_API_BASE_URL=http://localhost:8000` or update the Vite proxy target.
- **Backend Environment (`backend/.env` — copy from `backend/.env.example`, ignored by Git):**

| Variable | Required? | Feature Enabled | Local Dev Default / Behavior |
|---|---|---|---|
| `MONGO_URL` | Optional | MongoDB persistence (`MongoRepository`) | Unset → falls back to `InMemoryRepository` |
| `DB_NAME` | Optional | MongoDB database name | `"offerguard"` |
| `GEMINI_API_KEY` | Optional | Future Gemini AI provider (`AIAnalysisProvider`) | Unset → uses `DeterministicRuleProvider` (no AI key needed) |
| `SECRET_KEY` | Optional | Signed JWT / session auth | Unset → uses explicit `X-Demo-Role` demo boundary |
| `CORS_ORIGINS` | Optional | Allowed frontend origins | `http://localhost:3000,http://127.0.0.1:3000` |
| `APP_ENV` | Optional | Runtime environment label | `"development"` |
| `APP_TZ` | Optional | Server date timezone | `"UTC"` |
| `DEMO_SEED_ENABLED` | Optional | Idempotent synthetic demo seeding on startup | `"true"` in development, `"false"` otherwise |

> **Security:** Never place `MONGO_URL`, `GEMINI_API_KEY`, or `SECRET_KEY` in `frontend/` (`VITE_*` variables are bundled into browser code) and never log or commit `backend/.env`.

## 2. Demo Authorization Boundary

Privileged endpoints enforce server-side role checks via `X-Demo-Role` (`Candidate`, `Company / HR`, `Reviewer`, `Recipient Preview`).
> **Important:** Header-based role selection is an explicit hackathon demo boundary and **not** production authentication. Replace `backend/lib/auth.py` with verified JWT/session auth before production deployment.

## 3. Core Endpoints & Workflow Mapping

| Frontend Workflow | Method & Endpoint | Notes / Role |
|---|---|---|
| Health & DB probe | `GET /api/health` | Reports `api` and `database` (`connected` / `unconfigured` / `unavailable`) |
| Offer Records (`Offers.tsx`, `OfferDetail.tsx`) | `GET /api/v1/offers`, `GET /api/v1/offers/{offer_id}`, `POST /api/v1/offers`, `PATCH /api/v1/offers/{offer_id}` | `POST` runs deterministic analysis and sets `issuerStatus: "Unverified"` |
| Offer Analysis (`Analysis.tsx`) | `POST /api/v1/verification/analyze` | Fee clauses, CTC math, prompt-injection guard, SHA-256 duplicate/mismatch check |
| Company Verification (`Verification.tsx`) | `GET /api/v1/verification/{offer_id}`, `POST /api/v1/verification/{offer_id}/request`, `POST /api/v1/verification/{offer_id}/decide` | `/decide` requires `X-Demo-Role: Company / HR` |
| Compensation Sharing (`Sharing.tsx`, `RecipientPreview.tsx`) | `POST /api/v1/sharing/grants`, `GET /api/v1/sharing/grants`, `GET /api/v1/sharing/grants/{grant_id}/preview`, `POST /api/v1/sharing/grants/{grant_id}/revoke` | `/preview` enforces active/unexpired/unrevoked grant and filters to `grant.fields` |
| Fraud Reports (`Reports.tsx`) | `POST /api/v1/reports`, `GET /api/v1/reports`, `GET /api/v1/reports/{report_id}` | All new reports start in `Reported` status |
| Reviewer Console (`Reviewer.tsx`) | `GET /api/v1/reviewer/queue`, `POST /api/v1/reviewer/{report_id}/decision` | Requires `X-Demo-Role: Reviewer`; `confirm` requires `Under review`, `approved=true`, corroboration, and right-of-reply |
| Audit Timeline (`Activity.tsx`) | `GET /api/v1/activity` | Append-only audit events |

### Example: Analyze Offer (`POST /api/v1/verification/analyze`)
```json
{
  "label": "Genuine Offer",
  "fileName": "Offer_Letter_Aarav_Sharma.pdf",
  "senderEmail": "hr@northstar.example",
  "documentText": "Offer ID: NS-DEMO-1042. Fixed pay: INR 8,00,000. Variable pay: INR 2,50,000. Total CTC: INR 10,50,000.",
  "fields": {
    "offerId": "NS-DEMO-1042",
    "company": "Northstar Demo Systems",
    "candidate": "Aarav Sharma",
    "role": "Software Engineer",
    "fixedPay": 800000,
    "variablePay": 250000,
    "ctc": 1050000,
    "joiningDate": "15 July 2026",
    "senderDomain": "northstar.example",
    "location": "Bengaluru"
  }
}
```

### Standard Error Format
- `400 Bad Request` / `403 Forbidden` / `404 Not Found` / `409 Conflict` / `503 Service Unavailable`: `{"detail": "<reason>"}`
- `422 Unprocessable Entity`: FastAPI Pydantic validation error list `{"detail": [...]}`

## 4. Running Frontend & Backend Simultaneously

Terminal 1 (Backend on port `8000`):
```powershell
cd backend
uvicorn server:app --host 127.0.0.1 --port 8000 --reload
```

Terminal 2 (Frontend on port `3000`):
```powershell
cd frontend
npm run dev
```

## 5. Idempotent Demo Seeding

- On startup, if `DEMO_SEED_ENABLED=true`, the backend runs `seed_repository()` idempotently (inserting only missing synthetic `REC-1000..1006`, `GR-1001..1003`, `RPT-2001..2004`, `BL-0001`, and `EVT-0001..0010` records without overwriting user data).
- Run manually against MongoDB (or in-memory fallback):
  ```powershell
  cd backend
  .\.venv\Scripts\python.exe -m lib.seed
  ```

## 6. Render Deployment Configuration

### Backend Web Service
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn server:app --host 0.0.0.0 --port $PORT`
- **Environment Variables:**
  - `APP_ENV=production`
  - `MONGO_URL=<MongoDB Atlas URI>`
  - `DB_NAME=offerguard`
  - `GEMINI_API_KEY=<Google Gemini API Key>`
  - `GEMINI_MODEL=gemini-2.5-flash`
  - `CORS_ORIGINS=https://<your-frontend-service>.onrender.com`
  - `DEMO_SEED_ENABLED=true` *(set `false` once seeded or in real production)*

### Frontend Static Site
- **Root Directory:** `frontend`
- **Build Command:** `npm install && npm run build`
- **Publish Directory:** `dist`
- **Environment Variables:** `VITE_API_BASE_URL=https://offerguard-api-10lu.onrender.com`
- **Rewrite Rule (for SPA routes on refresh):** Source `/*` → Destination `/index.html` → Action `Rewrite`

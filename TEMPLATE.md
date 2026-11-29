# OfferGuard AI — Architecture & Developer Reference

Concise technical reference for developing, testing, and deploying **OfferGuard AI**.

## 1. Runtime & Ports

| Service | Directory | Local URL | Entrypoint |
|---|---|---|---|
| Frontend (Vite + React 19 + TS) | `frontend/` | `http://localhost:3000` | `frontend/src/main.tsx` → `App.tsx` |
| Backend (FastAPI + Pydantic v2) | `backend/` | `http://127.0.0.1:8000` | `backend/server.py` (`app`) |
| API Docs (Swagger / OpenAPI) | `backend/` | `http://127.0.0.1:8000/docs` | FastAPI built-in |

- Frontend reads `VITE_API_BASE_URL` (defaults to `http://127.0.0.1:8000`) in `frontend/src/lib/api.ts`.
- Never place secrets, `MONGO_URL`, or `GEMINI_API_KEY` in `frontend/.env` or any `VITE_*` variable.

---

## 2. Backend Architecture (`backend/`)

- **`backend/lib/config.py`:** Loads `APP_ENV`, `APP_TZ`, `CORS_ORIGINS`, `DEMO_SEED_ENABLED`, and optional `MONGO_URL`, `DB_NAME`, `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-2.5-flash`), and `SECRET_KEY`. Sensitive fields use `repr=False` and `CORS_ORIGINS` strips trailing slashes.
- **`backend/lib/db.py`:** Lazy `DatabaseManager` using Motor (`AsyncIOMotorClient`). Starts cleanly even if `MONGO_URL` is unset and reports `"connected"`, `"unconfigured"`, or `"unavailable"` via `GET /api/health`.
- **`backend/lib/repository.py`:** `OfferGuardRepository` interface with `InMemoryRepository` (local fallback) and `MongoRepository` (Atlas persistence). Persistence failures raise `StorageError` → HTTP `503` (never silently ignored).
- **`backend/lib/analyzer.py`:** Deterministic rules engine (`DeterministicRuleProvider`) + SHA-256 content hashing + normalized field comparisons + report entity extraction + reviewer confirmation guardrails.
- **`backend/lib/gemini.py`:** Uses `google-genai` (`http_options=types.HttpOptions(api_version="v1beta", timeout=15000)`) with `GeminiAnalysisOutput` Pydantic schema validation. Fails gracefully to deterministic checks on missing key, malformed JSON, timeout, rate limit (`429`), or API errors.
- **`backend/lib/auth.py`:** Explicit hackathon demo boundary via `X-Demo-Role` (`Candidate`, `Company / HR`, `Reviewer`, `Recipient Preview`). Enforces `403` on issuer/reviewer routes for unauthorized roles. **Must be replaced with real JWT/session auth before production PII.**
- **`backend/lib/seed.py`:** Idempotent demo seeding (`seed_repository()`), runnable via `.\.venv\Scripts\python.exe -m lib.seed` or automatically on boot when `DEMO_SEED_ENABLED=true`.

### REST Endpoints

- `GET /api/health`
- `GET /api/v1/offers`, `GET /api/v1/offers/{offer_id}`, `POST /api/v1/offers`, `PATCH /api/v1/offers/{offer_id}`
- `POST /api/v1/verification/analyze`, `GET /api/v1/verification/{offer_id}`, `POST /api/v1/verification/{offer_id}/request`, `POST /api/v1/verification/{offer_id}/decide`
- `POST /api/v1/sharing/grants`, `GET /api/v1/sharing/grants`, `GET /api/v1/sharing/grants/{grant_id}/preview`, `POST /api/v1/sharing/grants/{grant_id}/revoke`
- `POST /api/v1/reports`, `GET /api/v1/reports`, `GET /api/v1/reports/{report_id}`
- `GET /api/v1/reviewer/queue`, `POST /api/v1/reviewer/{report_id}/decision`
- `GET /api/v1/activity`

---

## 3. Frontend Architecture (`frontend/`)

- **State & Sync (`frontend/src/state/DemoStore.tsx`):** `DemoProvider` wraps `<App />` in `main.tsx`. Probes `/api/health` on mount:
  - `dataMode === "backend"`: hydrates from FastAPI and executes mutations against `/api/v1/*`.
  - `dataMode === "demo-fallback"`: runs local synthetic `DemoStore` (`localStorage`) with an explicit amber banner and `Retry` button.
- **Routes (`frontend/src/App.tsx`):**
  - `/` (`Dashboard`), `/analysis` (`Analysis`), `/offers` (`Offers`), `/offers/:offerId` (`OfferDetail`), `/verification` (`Verification`), `/sharing` (`Sharing`), `/reports` (`Reports`), `/reviewer` (`Reviewer`), `/activity` (`Activity`), `/settings` (`Settings`), `/recipient-preview` & `/recipient-preview/:id` (`RecipientPreview`).
- **UI Primitives (`frontend/src/components/ui/`):** shadcn base-nova built on `@base-ui/react` (uses `render={<El />}` rather than `asChild`).
- **Brand Assets (`frontend/public/`):** `offer-guard-logo.png`, `offer-guard-icon.png`, `favicon.ico`, `favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png`.

---

## 4. Domain & Security Invariants

1. **Two Independent Signals:** `aiRisk` (`Low` / `Medium` / `High`) never changes `issuerStatus` (`Unverified` / `Pending` / `Confirmed` / `Disputed`), never declares fraud, and never blacklists a company.
2. **Hash Semantics:** A SHA-256 hash detects duplicates or alterations; it is never proof of authenticity.
3. **Untrusted Input:** Document and email text are wrapped in `<untrusted_offer_document>` / `<untrusted_email>` tags; embedded override instructions are flagged as `prompt-injection`.
4. **Sharing & Reviewer Guardrails:** Revoked/expired grants return `403` on preview; `Confirmed fraud` and blacklist publication require `Under review` status, `approved=true`, corroborating evidence, and `rightOfReply` requested.

---

## 5. Verification Commands

```powershell
# Backend (from backend/)
.\.venv\Scripts\python.exe -m pytest -v

# Frontend (from frontend/)
npm run lint
npm run typecheck
npx vitest run
npm run build
```

For Render deployment settings and API payload examples, see [docs/BACKEND_INTEGRATION.md](docs/BACKEND_INTEGRATION.md).

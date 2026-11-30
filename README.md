# OfferGuard AI 🛡️

**AI-Powered Internship and Job Offer Risk Assessment Platform**

OfferGuard AI helps students evaluate internship and job opportunities by identifying potential warning signs, assessing offer credibility, and presenting explainable risk findings using AI.

## 🌐 Live Demo

- **Frontend:** https://offerguard-frontend.onrender.com/
- **Backend API:** https://offerguard-api-10lu.onrender.com
- **API Health Check:** https://offerguard-api-10lu.onrender.com/api/health

## ✨ Features

- **AI-Powered Risk Analysis:** Uses Google Gemini to assess suspicious offer descriptions and identify potential warning signs.
- **Explainable Findings:** Provides structured findings and risk indicators to help users understand an assessment.
- **Offer Management:** Stores and retrieves offer records using MongoDB.
- **Sharing Controls:** Supports controlled offer previews and sharing grants.
- **Reporting Workflow:** Supports reporting and review workflows for suspicious opportunities.
- **Risk and Issuer Status Separation:** Keeps AI-generated risk assessments separate from issuer verification status.
- **Live Backend Integration:** Connects the React frontend to the deployed FastAPI backend.
- **Demo Data:** Supports demonstration workflows using synthetic data.

## 🧰 Tech Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, FastAPI |
| Database | MongoDB Atlas |
| AI | Google Gemini API |
| Testing | Pytest, Vitest |
| Deployment | Render |

## 🏗️ Architecture

```text
User
  |
  v
React + TypeScript Frontend
(Render Static Site)
  |
  v
FastAPI Backend
(Render Web Service)
  |
  +---- Google Gemini API
  |
  +---- MongoDB Atlas
```

## 🚀 Run Locally

### Prerequisites

- Node.js and npm
- Python 3.10+
- MongoDB Atlas account or a compatible MongoDB instance
- Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/jaswantmp/promptwars-2026.git
cd promptwars-2026
```

### 2. Configure the backend

```bash
cd backend
pip install -r requirements.txt
```

Create a `.env` file in the backend directory using the environment variable names expected by the application configuration.

```env
APP_ENV=development
MONGO_URL=your_mongodb_connection_string
DB_NAME=offerguard
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
SECRET_KEY=your_local_secret_key
CORS_ORIGINS=http://localhost:5173
```

Keep your actual credentials private. Never commit `.env` files or expose API keys in frontend code.

Start the backend:

```bash
uvicorn server:app --reload
```

### 3. Configure the frontend

Open a new terminal:

```bash
cd frontend
npm install
```

Create a `.env` file in the frontend directory:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Start the frontend:

```bash
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

## 🔌 API and Health Check

The deployed backend health endpoint is:

https://offerguard-api-10lu.onrender.com/api/health

The health response reports API status, database connectivity, storage mode, Gemini configuration, and the current authentication boundary.

For available API routes, inspect the FastAPI application or visit:

- [Swagger UI](https://offerguard-api-10lu.onrender.com/docs)
- [OpenAPI Schema](https://offerguard-api-10lu.onrender.com/openapi.json)

## 🧪 Testing

### Backend

From the `backend` directory:

```bash
pytest
```

### Frontend

From the `frontend` directory:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## 🔐 Security and Limitations

- The current authentication boundary uses demo role headers and is **not production authentication**. Anyone who can reach the API can send any `X-Demo-Role` value, so issuer and reviewer actions are not protected against a determined caller.
- Sharing grants are not owner-scoped. `GET /api/v1/sharing/grants` lists every grant ID, and a grant ID is what opens the recipient preview. IDs use 128-bit random tokens, but real authentication with owner-scoped grant listing is required before any non-demo use.
- Only issuer-confirmed fields (and `fixedPay`/`variablePay` when the offer and its `ctc` are issuer-confirmed) can be shared; unconfirmed fields are rejected with HTTP 422.
- Gemini analysis runs in a worker thread with a 15-second timeout. On any failure, the API falls back to deterministic results and reports `deterministic-fallback`.
- Use synthetic demonstration data only; do not upload real personal or confidential documents.
- AI-generated risk assessments are advisory and should not be treated as definitive proof of fraud.
- A hash alone does not establish that an offer is authentic.
- Reports do not automatically blacklist an issuer; review workflows should preserve appropriate review and appeal opportunities.
- Configure production secrets and CORS origins securely before any real-world deployment.

## 📌 Project Purpose

OfferGuard AI aims to help students make more informed decisions about internship and job opportunities by highlighting potential risks and explaining the evidence behind AI-generated assessments.

**Note:** This is a demonstration project. Risk scores are advisory and do not guarantee that an opportunity is genuine or fraudulent.

## 👨‍💻 Repository

GitHub: https://github.com/jaswantmp/promptwars-2026

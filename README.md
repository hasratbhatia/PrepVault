# PrepVault - AI Interview & Placement Preparation Platform

**Prepare Smarter. Perform Better. Get Hired.**

PrepVault is our B.Tech CSE final-year capstone project built with React, FastAPI, and MongoDB. It helps **Students**, **Working Professionals**, and **Administrators** practice mock interviews (Technical, HR, Aptitude, Coding, Full Mock, and Resume-Based), run coding problems in multiple languages, check resume ATS scores, track topic-wise learning progress, and view analytics.

## Tech Stack
- **Frontend:** React (Vite), JavaScript, Tailwind CSS, React Router, Axios, Recharts, Monaco Editor, Web Speech API
- **Backend:** Python, FastAPI, Pydantic, PyMongo, JWT (`python-jose`), `bcrypt`, `slowapi`, `pypdf`, `python-docx`, `httpx`
- **Database:** MongoDB
- **AI & Coding Sandbox:** Google Gemini API (with OpenAI option and built-in offline rubric fallback), Judge0 / Piston sandbox

## Environment Setup
1. Copy `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Add your `GEMINI_API_KEY` in `.env` for live AI question generation, evaluation, and resume checks. Without an API key, the backend uses its built-in fallback logic.
3. Coding execution uses `SANDBOX_PROVIDER=judge0` (`https://ce.judge0.com`) or `piston` (`https://emkc.org/api/v2/piston`) so user code never runs on the main backend server.

## Quick Run (Windows PowerShell)
From the project folder (`c:\Users\guruji\Desktop\prepvault`):
```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```
This starts MongoDB on `127.0.0.1:27017`, seeds initial data, and launches:
- **Frontend:** `http://localhost:5173`
- **Backend & Swagger Docs:** `http://127.0.0.1:8000/docs`

## Manual Setup
### 1. Start MongoDB
Make sure MongoDB is running at `MONGODB_URI` (default `mongodb://127.0.0.1:27017`).

### 2. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.seeds.seed_data
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend
```powershell
cd frontend
npm install
npm run dev
```

## Demo Login Accounts
- **Student:** `student@prepvault.dev` / `Student@123456`
- **Working Professional:** `pro@prepvault.dev` / `Pro@123456`
- **Admin (`/admin/login`):** `admin@prepvault.dev` / `Admin@123456`

## Running Tests
```powershell
# Backend tests
cd backend && .\.venv\Scripts\python.exe -m pytest -v

# Frontend tests
cd frontend && npm test
```

## Project Docs
- [Architecture & API Summary](./docs/architecture.md)
- [MongoDB Schema Diagram](./docs/schema-diagram.md)

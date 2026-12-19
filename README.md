# TECHNOVA — Intelligent Emergency Patient Prioritization (Hackathon Prototype)
Problem Statement 2.4 · *Forty Patients, One Hour*

> **Safety:** decision-support **demonstration**, not a medical device and not approved for clinical use. All patients are **synthetic**.
> The software never diagnoses, never replaces clinicians, treats missing vitals as **Not recorded** (never normal), and staff overrides always win.

## 1. Problem and solution
~40 patients can arrive in an hour with incomplete data. TECHNOVA builds a dynamic **staff-review queue** from (a) an experimental ML observation signal,
(b) a transparent configurable rule policy and (c) staff overrides, explains each entry with Gemini, reassesses when readings change, and audits everything.

## 2. Features
Dashboard KPIs (all computed from the DB) · smart partial intake · dynamic queue (search, filters, sort, live highlight) · patient detail with trend charts and before/after ·
Gemini explanations (structured JSON, validated, fallback) · reassessment · **Simulate 40 patient surge** · **Simulate patient deterioration** (P014) · staff override with mandatory reason ·
audit timeline with filters · live monitoring (3 s polling) · CSV export · Reset demonstration.

## 3. Architecture
```
React (Vite, TS, Tailwind, Recharts, Framer Motion)  --REST/JSON-->  FastAPI
                                                                      ├─ routes/api.py            endpoints
                                                                      ├─ services/patient_service  workflow (intake, reassess, override)
                                                                      ├─ services/ml_service       scikit-learn signal + drivers
                                                                      ├─ services/prioritization   configurable review policy
                                                                      ├─ services/gemini_service   Gemini (key stays server-side)
                                                                      ├─ services/audit_service    audit log
                                                                      └─ SQLAlchemy -> SQLite (PostgreSQL-ready via DATABASE_URL)
```

## 4. ML pipeline (`backend/app/ml`)
`train.py` → generate/load data → `preprocess.clean` (implausible → NaN) → `build_features` (6 vitals + 6 missing flags + 4 deltas vs. previous reading + n_missing)
→ train Logistic Regression, Random Forest, Gradient Boosting (+XGBoost if installed) → `evaluate.py` (precision, recall, F1, ROC-AUC, confusion matrix) → best by ROC-AUC/F1 saved to `model.pkl`; metrics in `metrics.json` (shown in Settings).
**Honesty:** no open dataset gives a legitimate triage label mapped to our intake fields, so the fallback label is only "synthetic generator cohort". The model recognises *generated physiological patterns*; metrics reflect synthetic data and **do not imply clinical validity**.
The ML signal is kept separate from the review category, which comes from `prioritization_service.py` (thresholds editable in `CONFIG`). Readings missing = flagged to the model and never assumed normal.

## 5. Gemini integration (for judges)
* **Where:** `backend/app/services/gemini_service.py` via the official `google-genai` SDK, called on registration, reassessment, manual request and for the top surge patients (background task).
* **What is sent:** only recorded facts + rule flags + missing list + ML signal; missing values are literally "Not recorded".
* **Validation:** JSON mime-type + Pydantic schema; responses with diagnosis/treatment wording are rejected; safety disclaimer is fixed server-side.
* **Errors:** no key / timeout / quota / bad JSON → deterministic template explanation, source labelled `fallback`, reason stored.
* **Why it can't decide:** Gemini receives the category as context only; ordering never depends on its output.

## 6. Database (SQLite → PostgreSQL by changing `DATABASE_URL`)
`patients` (demographics, automated suggestion fields, **separate** staff override fields) · `observations` · `explanations` · `overrides` · `audit_log`.

## 7. API (interactive docs at http://localhost:8000/docs)
`POST/GET /patients`, `GET/PUT /patients/{id}`, `POST /patients/{id}/reassess|explain|override|review`, `GET /patients/{id}/history`, `GET /audit`, `GET /explanations`,
`POST /simulation/surge|deterioration|reset`, `GET /dashboard/stats`, `GET /monitoring`, `GET /config`, `GET /ml/metrics`, `GET /export/csv`, `GET /health`.

## 8. Run it
See "Quick start" below.

### Quick start
```bash
# Terminal 1 - backend
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows   (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env            # (macOS/Linux: cp .env.example .env) then paste your GEMINI_API_KEY
python -m app.ml.train            # optional: auto-runs on first start if model.pkl is missing
uvicorn app.main:app --reload --port 8000

# Terminal 2 - frontend
cd frontend
npm install
npm run dev                       # open http://localhost:5173
```
Docker alternative: create `backend/.env`, then `docker compose up --build`.
Verify the backend any time with `python smoke_test.py` (runs the whole demo script end-to-end, no API key needed).

## 9. Demo script (9 steps)
1 Overview (empty) → 2 **SIMULATE 40 PATIENT SURGE** → 3 Queue: 40 rows, incomplete badges, search/filter → 4 open a patient: ML signal + Gemini panel →
5 **SIMULATE PATIENT DETERIORATION** (jumps to P014: 88/97/18 → 116/89/28) → 6 see before/after, new flags, queue position jump, new explanation →
7 **Override priority** with a reason → 8 **Update observations** again: automated suggestion changes, staff override stays → 9 Audit History (filter P014).

## 10. Known limitations
Synthetic data only · not clinically validated · rule thresholds are illustrative · a reassessment stores only what was measured (unmeasured fields show Not recorded) ·
polling instead of WebSockets · no authentication/RBAC · single-process SQLite · dark mode and multilingual UI not implemented · Gemini quality depends on the model/key.

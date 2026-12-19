# Sentinel AI (ANOVEX) — DDoS Anomaly Detection & Analysis Platform

Sentinel AI is a full-stack cybersecurity analytics platform for **DDoS Anomaly Detection** built on the **CIC-DDoS2019** dataset (`DOI: 10.17632/ssnc74xm6r.1`). It pairs a **normal-only Isolation Forest** anomaly detection engine and **Stage-2 Random Forest attack-family classifier** with a **FastAPI** backend and a **React + TypeScript + Tailwind CSS** cybersecurity dashboard.

---

## Architecture

```text
ANOVEX/
├── ai/
│   ├── models/              # Trained Isolation Forest & Random Forest bundles (.joblib)
│   ├── reports/             # EDA & held-out evaluation reports (JSON)
│   ├── src/
│   │   ├── data/            # CSV loader, column normalization, target separation
│   │   ├── features/        # Full (77-feature) & Manual (14-feature) schemas
│   │   ├── preprocessing/   # Leak-free FlowPreprocessor (median imputer + RobustScaler)
│   │   ├── training/        # Normal-only IF training, threshold calibration, EDA
│   │   ├── evaluation/      # Precision, Recall, F1, FPR, ROC/PR curves, Confusion Matrix
│   │   └── inference/       # AnomalyInferenceEngine + Explainable AI observations
│   ├── tests/               # AI unit & pipeline tests
│   └── requirements.txt
├── backend/
│   ├── sentinel/
│   │   ├── api/             # FastAPI app (/health, /topology, /simulation/run, /api/v1/*)
│   │   ├── core/            # Domain models & Topology graph
│   │   ├── detection/       # Legacy RuleBasedDetector (simulation baseline)
│   │   ├── prevention/      # In-process SimulatedFirewall
│   │   ├── schemas/         # Pydantic v2 request/response schemas
│   │   ├── services/        # Analysis orchestrator, SQLite history, PDF/CSV reporting
│   │   └── simulation/      # Deterministic packet simulation engine
│   ├── tests/               # Backend & ML API tests
│   └── pyproject.toml
├── frontend/                # React 18 + TypeScript + Vite + Tailwind CSS + Recharts
├── docs/
│   ├── PROJECT_AUDIT.md
│   └── FINAL_IMPLEMENTATION_REPORT.md
└── .gitignore
```

---

## Quick Start (Windows 11 / PowerShell)

### 1. Backend Setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev,ml]"
```

### 2. Train & Evaluate AI Models (requires `cicddos2019_dataset.csv` in repo root)
Download `cicddos2019_dataset.csv` (CIC-DDoS2019, `10.17632/ssnc74xm6r.1`) into the repository root, then run:
```powershell
$env:PYTHONPATH = (Get-Location).Path
.\backend\.venv\Scripts\python.exe -m ai.src.training.train
```

### 3. Start Backend API
```powershell
cd backend
$env:PYTHONPATH = (Resolve-Path ..).Path
.\.venv\Scripts\python.exe -m uvicorn sentinel.api.app:app --reload --port 8000
```
Swagger UI: `http://127.0.0.1:8000/docs`

### 4. Start Frontend Dashboard
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## Key API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check |
| `GET` | `/topology` | Demo network topology |
| `POST` | `/simulation/run` | Legacy rule-based packet simulation |
| `GET` | `/api/v1/models/status` | Loaded ML model status & feature counts |
| `GET` | `/api/v1/models/metrics` | Held-out evaluation metrics & dataset EDA |
| `POST` | `/api/v1/analyze/manual` | Analyze 14-feature manual flow input |
| `POST` | `/api/v1/analyze/csv` | Analyze uploaded CIC-DDoS2019 or 14F CSV |
| `GET` | `/api/v1/analysis` | List saved SQLite analysis sessions |
| `GET` | `/api/v1/analysis/{id}` | Retrieve full session details |
| `GET` | `/api/v1/analysis/{id}/export` | Export session report (`?format=pdf\|csv`) |
| `GET` | `/api/v1/analytics/overview` | Cumulative flow statistics |
| `GET` | `/api/v1/analytics/distribution` | Attack family & dataset distributions |

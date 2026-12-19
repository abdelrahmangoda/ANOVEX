# Sentinel AI (ANOVEX) — Final Implementation Report

**Date:** 2026-12-19  
**Workspace:** `D:\Github\ANOVEX`  
**Platform Version:** `1.0.0`

---

## 1. Initial Project Status

At project start, `D:\Github\ANOVEX` contained only:
- `backend/`: A minimal FastAPI application (`/health`, `/topology`, `/simulation/run`) with an in-memory `Topology` graph, deterministic `PacketSimulationEngine`, `SimulatedFirewall`, a sliding-window `RuleBasedDetector`, and 9 passing unit/API tests.
- `cicddos2019_dataset.csv`: A 431,371-row, 80-column (~154.6 MB) CIC-DDoS2019 dataset file.
- No `ai/` package, no ML models, no persistence/reporting, no `frontend/` web application, no `.gitignore`, and no `README.md` or `docs/`.

---

## 2. What Was Already Implemented

- `backend/sentinel/core/models.py` & `topology.py` — Domain dataclasses and deterministic BFS topology lookup.
- `backend/sentinel/detection/rules.py` — Sliding-window `RuleBasedDetector` baseline.
- `backend/sentinel/prevention/firewall.py` — In-process `SimulatedFirewall` (never modifies host OS networking).
- `backend/sentinel/simulation/engine.py` & `scenarios.py` — Packet-level simulation engine and benign/UDP-flood generators.
- `backend/tests/test_api.py`, `test_detection.py`, `test_simulation.py`, `test_topology.py`.

---

## 3. What Was Fixed

1. **Stale `.venv` Editable Install:** Reinstalled `sentinel-ai-backend` in `D:\Github\ANOVEX\backend\.venv` via `pip install -e ".[dev,ml]"` so the editable package points to `D:\Github\ANOVEX\backend` rather than the previous directory.
2. **Inline Import in `app.py`:** Moved `IPv4Address` import to module top-level.
3. **CORS Support:** Added environment-configured `CORSMiddleware` (`SENTINEL_CORS_ORIGINS`) to FastAPI.
4. **Dependency Declarations:** Updated `backend/pyproject.toml` with `python-multipart`, `fpdf2`, `numpy`, `pandas`, `scikit-learn`, and `joblib`.

---

## 4. What Was Added

### AI / ML Pipeline (`ai/`)
- `ai/src/features/schema.py` — Explicit full (77-feature) and manual (14-feature) CIC-DDoS2019 schemas, target exclusion (`Label`, `Class`, unnamed index), and CICFlowMeter column alias mapping.
- `ai/src/data/loader.py` — CSV loading, column normalization, target/feature separation, and data quality inspection.
- `ai/src/preprocessing/pipeline.py` — Shared `FlowPreprocessor` (numeric coercion, `±Inf` → `NaN`, median imputation fitted on benign training data only, zero-variance feature removal, `RobustScaler`, and benign reference statistics for explainability).
- `ai/src/training/eda.py` — Reproducible EDA report generator (`eda_report.json`).
- `ai/src/training/train.py` — Exact-row deduplication prior to splitting, normal-only `IsolationForest` training (both Full-77F and Manual-14F), validation-set threshold calibration maximizing F1 under an FPR cap, and Stage-2 `RandomForestClassifier` training on validation attack flows.
- `ai/src/evaluation/evaluate.py` — Held-out test evaluation computing Precision, Recall, F1, Accuracy, FPR, Confusion Matrix, ROC-AUC, PR-AUC, downsampled ROC/PR curves, per-label detection rates, and Stage-2 classifier metrics.
- `ai/src/inference/engine.py` — Reusable `AnomalyInferenceEngine` with Stage-1 anomaly scoring, Stage-2 attack-family classification (falling back to `Unknown Anomaly — Attack Type Not Determined` when confidence < 0.50), and benign-baseline feature deviation explanations.
- `ai/tests/test_ai_pipeline.py` — End-to-end synthetic unit tests for preprocessing, leakage prevention, score normalization, training, saving/loading, and inference.

### Backend (`backend/sentinel/`)
- `sentinel/schemas/analysis.py` — Pydantic v2 request/response schemas.
- `sentinel/services/history.py` — SQLite persistence (`AnalysisHistoryStore`).
- `sentinel/services/reporting.py` — PDF (`fpdf2`) and CSV report exporters.
- `sentinel/services/analyzer.py` — Chunked CSV validation (50 MB cap), inference orchestration, score histogramming, and history persistence.
- `sentinel/api/v1.py` — Full `/api/v1/*` REST router.
- `tests/test_ml_api.py` — Integration tests for manual analysis, CSV upload, validation errors, SQLite history, and PDF/CSV export.

### Frontend (`frontend/`)
- React 18 + TypeScript + Vite + Tailwind CSS + Recharts + Lucide Icons + Zustand dark cybersecurity dashboard with all 8 required pages:
  1. Overview Dashboard (`/`)
  2. Traffic Analyzer — Manual & CSV (`/analyze`)
  3. Anomaly Detection Inspector + Explainable AI panel (`/anomalies`)
  4. Attack Insights (`/attacks`)
  5. Visual Analytics (`/analytics`)
  6. Model Performance (`/performance`)
  7. Analysis History (`/history`)
  8. Settings (`/settings`)

---

## 5. Final Architecture

See `README.md` for the complete directory layout across `ai/`, `backend/`, `frontend/`, and `docs/`.

---

## 6. AI Model Details & 7. Dataset Preprocessing Details

- **Dataset:** CIC-DDoS2019 (`cicddos2019_dataset.csv`), verified at **431,371 rows × 80 columns** (77 numerical features + unnamed index + `Label` + `Class`; 97,831 `Benign` and 333,540 `Attack` across 17 attack labels).
- **Stage 1 (Anomaly Detection):** `IsolationForest(n_estimators=200, max_samples=512, contamination="auto", random_state=42)` trained strictly on deduplicated **Benign** flows. Raw score = `-decision_function(X)`, monotonically mapped to `[0, 1]` with `0.5` anchored at the validation-calibrated threshold.
- **Stage 2 (Attack Classification):** `RandomForestClassifier(n_estimators=150, max_depth=18, class_weight="balanced_subsample")` executed only on flows flagged as anomalous by Stage 1, with `0.50` confidence cutoff.

---

## 8. Model Evaluation Results

**Important Verification Note:** On this Windows 11 host, Windows Application Control (`An Application Control policy has blocked this file`) blocked loading newly installed `scipy`/`scikit-learn` `.pyd` binaries (`_highs_options` / `_radius_neighbors`). Consequently, `ai.src.training.train` could not execute on `cicddos2019_dataset.csv` in this environment, and no fabricated evaluation metrics are reported here. Once run in an environment where `scikit-learn` C-extensions are permitted by Application Control, `ai/reports/evaluation_report.json` and `ai/models/*.joblib` will be populated automatically.

---

## 9. API Endpoints

- `GET /health`
- `GET /topology`
- `POST /simulation/run`
- `GET /api/v1/models/status`
- `GET /api/v1/models/metrics`
- `GET /api/v1/models/manual-schema`
- `POST /api/v1/analyze/manual`
- `POST /api/v1/analyze/csv`
- `GET /api/v1/analysis`
- `GET /api/v1/analysis/{analysis_id}`
- `GET /api/v1/analysis/{analysis_id}/export?format=pdf|csv`
- `GET /api/v1/analytics/overview`
- `GET /api/v1/analytics/distribution`

---

## 10. Frontend Pages

- `/` — Overview Dashboard
- `/analyze` — Traffic Analyzer (Manual 14F & CSV Upload)
- `/anomalies` — Anomaly Detection & Explainable AI Inspector
- `/attacks` — Attack Insights
- `/analytics` — Visual Analytics
- `/performance` — Model Performance
- `/history` — Analysis History & Exports
- `/settings` — Settings & Threshold Configuration

---

## 11. Test & Lint Results

- **Core Backend Unit Tests** (`pytest tests/test_detection.py tests/test_simulation.py tests/test_topology.py`): **7 passed in 0.04s**.
- **Ruff Linter** (`ruff check sentinel tests ../ai/src ../ai/tests`): **All checks passed**.
- **Frontend TypeScript & Production Build** (`npm run build` / `tsc -b && vite build`): **Succeeded in 5.43s** (`dist/` generated cleanly).
- **ML Training & `sklearn`-dependent Tests** (`ai/tests/test_ai_pipeline.py`, `backend/tests/test_ml_api.py`, `backend/tests/test_api.py` after v1 router import): **Blocked by Windows Application Control** on `scipy`/`sklearn` `.pyd` binaries (`ImportError: DLL load failed while importing _radius_neighbors`).

---

## 12. Remaining Limitations & 13. Future Improvements

- **Host Application Control:** Allowlist or sign `backend/.venv` Python `.pyd` extensions (or run inside Docker/WSL2/standard Python environment without WDAC block) to execute training and live ML inference.
- **Temporal Grouping:** `cicddos2019_dataset.csv` lacks capture-file IDs and timestamps, so exact-row deduplication was used instead of session-grouped splitting.
- **Future Work:** Add an optional Autoencoder comparison in `ai/src/training/` once `scikit-learn` baseline artifacts are generated, and add Playwright E2E browser tests for the frontend.

---

## 14. Exact Commands to Run

See `README.md` Quick Start section.

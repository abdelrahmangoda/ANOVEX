# Sentinel AI (ANOVEX) — Project Audit Report

**Audit Date:** 2026-12-19  
**Workspace Root:** `D:\Github\ANOVEX`  
**Backend Package:** `sentinel-ai-backend` (`v0.1.0`)

---

## 1. Executive Summary

The repository currently contains a minimal, working Python/FastAPI backend (`backend/`) with a deterministic in-memory packet simulation engine, a rule-based DDoS detector, a simulated firewall, and a local copy of the CIC-DDoS2019 dataset (`cicddos2019_dataset.csv`, 431,371 flow records, 80 columns, ~154.6 MB).

There is currently **no AI/ML pipeline**, **no trained anomaly detection model**, **no persistent database or reporting**, and **no frontend**. The existing `backend/` tests (9 tests) and linter (`ruff`) pass, but the editable package installation inside `backend/.venv` still points to an older source path (`C:\Users\Abdelrahman\Desktop\Projects\ML\sentinel-ai-v0.1.0\sentinel-ai\backend`).

---

## 2. Current Project Architecture

```text
D:\Github\ANOVEX\
├── backend/
│   ├── pyproject.toml
│   ├── sentinel/
│   │   ├── api/app.py                 # FastAPI app (/health, /topology, /simulation/run)
│   │   ├── core/models.py             # Device, Link, SimPacket, SimulationResult, Detection
│   │   ├── core/topology.py           # In-memory Topology graph + BFS pathing
│   │   ├── detection/rules.py         # Sliding-window RuleBasedDetector
│   │   ├── monitoring/contracts.py    # TrafficSource Protocol + SimulatedTrafficSource
│   │   ├── prevention/firewall.py     # In-memory SimulatedFirewall
│   │   └── simulation/
│   │       ├── engine.py              # PacketSimulationEngine
│   │       └── scenarios.py           # make_udp_flood, make_benign_traffic
│   └── tests/
│       ├── test_api.py
│       ├── test_detection.py
│       ├── test_simulation.py
│       └── test_topology.py
└── cicddos2019_dataset.csv            # 431,371 rows x 80 cols (77 features + index + Label + Class)
```

---

## 3. Component Classification & Audit

| Component | Location | Status | Notes |
| :--- | :--- | :--- | :--- |
| FastAPI Health Endpoint | `backend/sentinel/api/app.py` (`GET /health`) | **Implemented and tested** | Returns `{"status": "ok", "service": "sentinel-ai"}`. Covered by `test_api.py`. |
| Topology Graph & Demo | `backend/sentinel/core/topology.py`, `GET /topology` | **Implemented but not fully tested** | `Topology.demo()`, `add_device`, `add_link`, `path` are unit-tested (`test_topology.py`), but `GET /topology` has no API test. |
| Packet Simulation Engine | `backend/sentinel/simulation/` | **Implemented and tested** | Deterministic simulation of benign and UDP flood packets with `SimulatedFirewall`. Covered by `test_simulation.py` and `test_api.py`. |
| Rule-Based Detector | `backend/sentinel/detection/rules.py` | **Implemented and tested** | Sliding-window rate threshold (`packet_rate_threshold=80`, `window_ms=1000.0`). Not an ML model; useful only as a legacy simulation baseline. |
| Monitoring Contracts | `backend/sentinel/monitoring/contracts.py` | **Partially implemented** | Defines `TrafficSource` protocol and `SimulatedTrafficSource`; unused by API or ML pipeline. |
| AI / ML Pipeline (`ai/`) | *(missing)* | **Not implemented** | No data loader, preprocessing, feature schema, Isolation Forest training, threshold calibration, evaluation, or model artifacts. |
| ML Inference Service | *(missing)* | **Not implemented** | No reusable inference or explainability service in `backend/`. |
| Manual & CSV Analysis APIs | *(missing)* | **Not implemented** | No `/api/v1/analyze/manual`, `/api/v1/analyze/csv`, `/api/v1/models/*`, or `/api/v1/analytics/*`. |
| Persistence & PDF Reporting | *(missing)* | **Not implemented** | No SQLite history storage, session retrieval, or PDF/CSV report export. |
| Frontend Dashboard (`frontend/`) | *(missing)* | **Not implemented** | No React/TypeScript/Vite/Tailwind UI. |
| Documentation & Repo Hygiene | *(missing)* | **Not implemented** | No `README.md`, `.gitignore`, or `docs/` architecture/API docs. |

---

## 4. Dataset Audit (`cicddos2019_dataset.csv`)

Verified directly from `D:\Github\ANOVEX\cicddos2019_dataset.csv`:
- **Total rows:** 431,371
- **Total columns:** 80
  - Column 0: `""` (unnamed integer row index — must be dropped during preprocessing, never used as a feature).
  - Columns 1–77: 77 numerical flow features (`Protocol`, `Flow Duration`, `Total Fwd Packets`, `Total Backward Packets`, `Fwd Packets Length Total`, `Bwd Packets Length Total`, `Flow Bytes/s`, `Flow Packets/s`, `Flow IAT Mean`, `Flow IAT Std`, `Packet Length Mean`, `Packet Length Std`, `SYN Flag Count`, `ACK Flag Count`, etc.).
  - Column 78: `Label` (18 classes: `Benign`: 97,831; `DrDoS_NTP`: 121,368; `TFTP`: 98,917; `Syn`: 49,373; `UDP`: 18,090; `DrDoS_UDP`: 10,420; `UDP-lag`: 8,872; `MSSQL`: 8,523; `DrDoS_MSSQL`: 6,212; `DrDoS_DNS`: 3,669; `DrDoS_SNMP`: 2,717; `LDAP`: 1,906; `DrDoS_LDAP`: 1,440; `Portmap`: 685; `NetBIOS`: 644; `DrDoS_NetBIOS`: 598; `UDPLag`: 55; `WebDDoS`: 51).
  - Column 79: `Class` (`Attack`: 333,540; `Benign`: 97,831).
- **Important schema observations:**
  - `Label` and `Class` are target columns and **must be excluded** from all anomaly detection and classification input features.
  - Note label variants `UDP-lag` vs `UDPLag` in the dataset.
  - Network flow datasets like CIC-DDoS2019 commonly contain `NaN`, `Infinity`, duplicate rows, and zero-variance columns (e.g., `Bwd PSH Flags`, `Fwd Avg Bytes/Bulk`, etc.) that must be systematically inspected and handled in the preprocessing pipeline.

---

## 5. Bugs, Technical Debt, Dependencies & Security Concerns

### Bugs & Technical Debt
1. **Stale Editable Install in `.venv`:** `pip list` shows `sentinel-ai-backend 0.1.0` editable location pointing to `C:\Users\Abdelrahman\Desktop\Projects\ML\sentinel-ai-v0.1.0\sentinel-ai\backend`. Running `uvicorn` outside `backend/` without `PYTHONPATH=.` would import the wrong/missing path unless reinstalled with `pip install -e .`.
2. **Inline Import in Route:** `backend/sentinel/api/app.py` imports `IPv4Address` inside `run_simulation()` loop instead of module top-level.
3. **No CORS Middleware:** FastAPI app has no `CORSMiddleware`, which will block browser requests from the React frontend.
4. **No Request/Response Schemas Module:** Pydantic models are inline in `app.py` rather than organized in `sentinel/schemas/`.
5. **Latency Calculation Bug in `engine.py`:** `if link.is_up and link.source in route and link.target in route` checks if both endpoints are anywhere in `route`, not necessarily adjacent along `route` (harmless for a 3-node line topology, but inaccurate for general graphs).

### Dependency Issues
1. `backend/.venv` currently only has FastAPI, Uvicorn, Pydantic, Pytest, HTTPX, and Ruff installed. The `[project.optional-dependencies] ml` group (`pandas`, `scikit-learn`, `joblib`) is **not installed** in `.venv` yet.
2. `numpy`, `python-multipart` (needed for FastAPI CSV `UploadFile`), and `reportlab` (or `fpdf2` for PDF report generation) are not yet in `pyproject.toml`.

### Security Concerns
1. **Unrestricted CORS:** Must be configured via environment variables (e.g., `SENTINEL_CORS_ORIGINS`), not left open or missing.
2. **CSV Upload Risks:** Future CSV upload must enforce file size limits, MIME/extension validation, chunked/streaming parsing, `NaN`/`Inf` sanitization, and never execute uploaded content or expose internal server paths in error messages.
3. **No Database / Temp File Hardening Yet:** SQLite path and model artifact paths must be configurable via environment variables and resolved safely relative to project root.

---

## 6. Recommended Improvements & Implementation Roadmap

1. **Phase 1 — Audit (Completed):** Documented current codebase, dataset schema, and gaps in `docs/PROJECT_AUDIT.md`.
2. **Phase 2 — AI Engine (`ai/`):**
   - Install ML dependencies (`pandas`, `numpy`, `scikit-learn`, `joblib`).
   - Build modular `ai/src/` pipeline: data inspection/cleaning, shared preprocessing (`ColumnTransformer` / `RobustScaler` + `SimpleImputer` + zero-variance drop + consistent feature ordering), **normal-only Isolation Forest** training, validation-based threshold calibration, held-out test evaluation (Precision, Recall, F1, FPR, ROC-AUC, PR-AUC, Confusion Matrix), and a **secondary supervised Random Forest attack-family classifier** (run only after an anomaly is detected, with `Unknown Anomaly — Attack Type Not Determined` fallback when confidence is low or unavailable).
   - Also train and evaluate a **manual-schema Isolation Forest** (for the 14 user-enterable flow features) so manual analysis uses a genuine model trained on the exact manual feature schema without fabricating the remaining 63 features!
   - Save artifacts to `ai/models/` and evaluation reports to `ai/reports/`.
3. **Phase 3 — Backend (`backend/`):**
   - Fix editable install (`pip install -e .[dev,ml]`).
   - Add `sentinel/schemas/`, `sentinel/services/` (ML inference, explainability, SQLite history, PDF/CSV report generator), and `sentinel/api/v1/` routes while preserving `/health`, `/topology`, and `/simulation/run`.
   - Add comprehensive backend & AI unit/integration tests.
4. **Phase 4 — Frontend (`frontend/`):**
   - Scaffold React + TypeScript + Vite + Tailwind CSS + Recharts + Lucide Icons + Zustand + React Router.
   - Implement all 8 required pages: Overview Dashboard, Traffic Analyzer (Manual & CSV), Anomaly Detection, Attack Insights, Visual Analytics, Model Performance, Analysis History, and Settings.
5. **Phase 5 & 6 — Integration & Final Validation:**
   - Verify end-to-end flows in live backend + frontend, run all test suites & linters, and write `docs/FINAL_IMPLEMENTATION_REPORT.md` + `README.md`.

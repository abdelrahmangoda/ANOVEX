# ANOVEX — Frontend Redesign & Virtual Network Lab Audit

**Audit Date:** 2026-12-19  
**Workspace:** `D:\Github\ANOVEX`

---

## 1. Current Frontend Architecture & Dependencies

- **Framework:** React `18.3.1` + TypeScript `~5.6.2` + Vite `6.4.6`
- **Styling:** Tailwind CSS `3.4.17`
- **Routing:** `react-router-dom` `7.1.1`
- **Charts:** `recharts` `2.15.0`
- **Icons:** `lucide-react` `0.468.0`
- **State Management:** `zustand` `5.0.2`
- **Newly Added:** `@xyflow/react` (installed for the interactive Virtual Network Lab canvas)

### Existing Pages (8 routes)
- `/` — `OverviewPage.tsx` (summary cards, recent sessions bar chart, traffic pie chart, model status)
- `/analyze` — `AnalyzerPage.tsx` (14-feature manual form + CSV upload)
- `/anomalies` — `AnomalyDetectionPage.tsx` (score histogram, flow table, explainability inspector)
- `/attacks` — `AttackInsightsPage.tsx` (Stage-1 vs Stage-2 breakdown)
- `/analytics` — `VisualAnalyticsPage.tsx` (protocol & CIC-DDoS2019 label distributions)
- `/performance` — `ModelPerformancePage.tsx` (Precision, Recall, F1, FPR, Confusion Matrix, ROC/PR curves, 3-model comparison)
- `/history` — `HistoryPage.tsx` (SQLite sessions list + PDF/CSV export)
- `/settings` — `SettingsPage.tsx` (normalized threshold slider + model metadata)

---

## 2. Backend APIs & Integration Status

- **Existing endpoints:**
  - `GET /health`
  - `GET /topology` (returns static 3-node demo topology)
  - `POST /simulation/run` (legacy rule-based UDP/benign packet simulation)
  - `GET /api/v1/models/status`, `GET /api/v1/models/metrics`, `GET /api/v1/models/manual-schema`
  - `POST /api/v1/analyze/manual`, `POST /api/v1/analyze/csv`
  - `GET /api/v1/analysis`, `GET /api/v1/analysis/{id}`, `GET /api/v1/analysis/{id}/export`
  - `GET /api/v1/analytics/overview`, `GET /api/v1/analytics/distribution`
- **Missing backend endpoints for Virtual Network Lab & Simulation Center:**
  - Topology CRUD + JSON import/export (`/api/v1/topologies/*`) with SQLite persistence.
  - Interactive Simulation Center (`/api/v1/simulation/start`, `pause`, `resume`, `stop`, `status`, `results`, `history`) that validates user topologies, computes paths between source/destination devices, generates model-compatible synthetic flows across 6 scenarios (`normal`, `udp_flood`, `syn_flood`, `http_flood`, `dns_amplification`, `custom_anomaly`), and runs them through the **actual `AnomalyInferenceEngine`** (never hardcoding predictions from scenario labels!).

---

## 3. Identified Gaps & Design Problems

1. **Brand Identity:** Currently branded as "Sentinel AI" across `index.html`, `DashboardLayout.tsx`, `reporting.py`, `app.py`, and `README.md`. Needs full rebranding to **ANOVEX — NETWORK ANOMALY INTELLIGENCE** with a custom geometric SVG logo component (no generic shield/padlock).
2. **Missing Virtual Network Lab (`/virtual-lab`):** No visual topology builder, device palette, contextual device/link property panels, starter templates, undo/redo, or JSON import/export.
3. **Missing Simulation Center (`/simulation-center`):** No live/batch simulation runner integrated with user-built topologies and the real ML inference engine.
4. **Missing Documentation / About Page (`/about`):** No in-app documentation/architecture reference page.
5. **Sidebar & Top Nav:** Sidebar is fixed-width on desktop (no collapse toggle), no breadcrumb/page-title bar, and no toast/notification system.

---

## 4. Implementation Plan

1. **Backend Extensions (`backend/sentinel/`):**
   - Add SQLite-backed `TopologyStore` + `/api/v1/topologies` CRUD & import/export endpoints.
   - Add `SimulationManager` + `/api/v1/simulation/*` endpoints supporting start, pause, resume, stop, status polling, batch results, history, and real `AnomalyInferenceEngine` scoring on topology-routed synthetic flows.
   - Update PDF/API branding to **ANOVEX**.
2. **Brand Identity & App Shell (`frontend/src/`):**
   - Create reusable `<AnovexLogo />` geometric SVG mark + wordmark.
   - Upgrade `DashboardLayout` with collapsible sidebar (11 navigation items), top breadcrumb/status bar, and toast notifications.
   - Update `index.html`, `package.json`, `reporting.py`, and docs to **ANOVEX — NETWORK ANOMALY INTELLIGENCE**.
3. **Virtual Network Lab (`/virtual-lab`):**
   - `@xyflow/react` canvas with grid, zoom/pan/fit, undo/redo, multi-select, custom device nodes across 4 categories (Infrastructure, End Devices, Security Devices, Simulation Nodes), contextual device & link property panels, 6 editable starter templates, topology validation, save/load/import/export, and direct "Launch Simulation" integration.
4. **Simulation Center (`/simulation-center`):**
   - Live & Batch simulation modes, 6 traffic scenarios, Start/Pause/Resume/Stop/Reset controls, live polling monitor, flow-by-flow ML predictions, and CSV/PDF export.
5. **Documentation / About Page (`/about`)** & **Enhanced Existing Pages**.

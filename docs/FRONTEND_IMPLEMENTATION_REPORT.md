# ANOVEX — Frontend Redesign & Virtual Network Lab Implementation Report

**Date:** 2026-12-19  
**Brand:** ANOVEX — Network Anomaly Intelligence (*Understand Traffic. Detect Anomalies.*)

---

## 1. Previous Frontend State
The initial frontend had 8 basic pages under Sentinel AI branding (`Overview`, `Traffic Analyzer`, `Anomaly Detection`, `Attack Insights`, `Visual Analytics`, `Model Performance`, `Analysis History`, `Settings`) with a fixed sidebar, no Virtual Network Lab, no Simulation Center, and no Documentation/About page.

---

## 2. New Design System & Brand Identity
- **Official Brand:** Rebranded all UI, browser tab title, SVG favicon, PDF reports, and API metadata to **ANOVEX — Network Anomaly Intelligence**.
- **Logo Component:** Created reusable geometric `<AnovexLogo />` (`frontend/src/components/AnovexLogo.tsx`) featuring a hexagonal anomaly-pulse vector mark (no generic shield/padlock).
- **Theme:** Deep navy/charcoal layered surfaces (`#060B14`, `#0B1221`, `#111A2E`), controlled sky/cyan accents, emerald/amber/rose semantic status indicators, and Inter/JetBrains Mono typography.
- **Navigation Shell:** Collapsible sidebar with 11 routes (9 primary + 2 secondary), top breadcrumb & live API/ML status bar, anomaly alert badge, and toast notification system (`ToastContainer.tsx`).

---

## 3. Virtual Network Lab (`/virtual-lab`)
- **Canvas:** `@xyflow/react` interactive workspace with grid background, zoom/pan/fit, minimap, undo/redo history, device duplication/deletion, and confirmation on workspace clear.
- **Device Palette (`deviceCatalog.ts`):** 20 distinct device types across 4 categories:
  - *Network Infrastructure:* Router, Layer 2 Switch, Layer 3 Switch, Firewall, Wireless AP, Gateway.
  - *End Devices:* Desktop PC, Laptop, Server, Web Server, DNS Server, Database Server, Client Device.
  - *Security Devices:* IDS Sensor, IPS Sensor, Monitoring Sensor, Security Gateway.
  - *Simulation Nodes (In-App Only):* Traffic Generator, Synthetic Attacker Node, Custom Network Node.
- **Contextual Properties Panel:** Edits General (name, enabled/disabled), Network (IP, MAC, subnet, VLAN), Interface (name, link speed), and Device-specific properties (firewall policy, server role, IDS engine), plus Link speed/status.
- **6 Editable Starter Templates (`starterTemplates.ts`):** Basic LAN, Client-Server Network, Multi-Subnet Network, Network with Firewall, Network with IDS Sensor, Security Monitoring Lab.
- **Persistence & Path Simulation:** Saves/loads/updates/deletes/exports/imports topologies via SQLite-backed `/api/v1/topologies/*` and runs path-validated ML simulations directly from the canvas.

---

## 4. Simulation Center (`/simulation-center`)
- **Scenarios:** Normal Traffic, UDP Flood, TCP SYN Flood, HTTP Flood, DNS Amplification, Custom Anomaly.
- **Modes & Controls:** Live streaming (polling `/api/v1/simulation/{id}/status`) and Batch modes with Start, Pause, Resume, Stop, and Reset controls.
- **ML Integration:** Generates 14-feature synthetic flows without leaking scenario labels into features and scores every flow through the trained `AnomalyInferenceEngine`.

---

## 5. Verification Summary
- **Completed and verified:**
  - `npm run build` (`tsc -b && vite build`): **Succeeded cleanly**.
  - `pytest` (AI + Backend integration & unit tests): **18 passed**.
  - `ruff check`: **All checks passed**.
  - Real CIC-DDoS2019 3-model comparison trained and saved in `ai/models/` and `ai/reports/evaluation_report.json` (`Mahalanobis-Envelope-Full-77F` F1 = **94.52%**, ROC-AUC = **0.9704**; `Mahalanobis-Envelope-Manual-14F` F1 = **92.45%**, ROC-AUC = **0.9567**).
- **Implemented but not fully verified:**
  - Interactive browser click-through of `@xyflow/react` drag-and-drop and live simulation polling in a headless browser.
- **Not implemented / remaining work:**
  - Multi-hop stateful TCP/IP packet routing (current engine uses deterministic shortest-path BFS over active links and enabled devices).
  - Public GitHub push (pending remote repository URL from user, as `gh` CLI is not installed).

"""Simulation Center service integrating Virtual Lab topologies with ML inference."""

from __future__ import annotations

import threading
import time
import uuid
from datetime import UTC, datetime
from typing import Any

import numpy as np
import pandas as pd
from ai.src.features.schema import MANUAL_FEATURE_NAMES

from sentinel.services.analyzer import SentinelAnalysisService
from sentinel.services.topologies import TopologyStore, find_topology_path

SCENARIO_PROFILES: dict[str, dict[str, Any]] = {
    "normal": {
        "label": "Normal Traffic",
        "protocol": 17,
        "duration_range": (18_000, 25_000),
        "fwd_pkts": (2, 2),
        "bwd_pkts": (2, 2),
        "pkt_len": (48, 115),
        "syn": (0, 0),
        "ack": (0, 0),
    },
    "udp_flood": {
        "label": "UDP Flood Pattern",
        "protocol": 17,
        "duration_range": (40, 600),
        "fwd_pkts": (250, 900),
        "bwd_pkts": (0, 0),
        "pkt_len": (450, 540),
        "syn": (0, 0),
        "ack": (0, 0),
    },
    "syn_flood": {
        "label": "TCP SYN Flood Pattern",
        "protocol": 6,
        "duration_range": (30, 400),
        "fwd_pkts": (150, 750),
        "bwd_pkts": (0, 1),
        "pkt_len": (40, 74),
        "syn": (120, 700),
        "ack": (0, 1),
    },
    "http_flood": {
        "label": "HTTP Flood Pattern",
        "protocol": 6,
        "duration_range": (200, 2500),
        "fwd_pkts": (80, 320),
        "bwd_pkts": (1, 6),
        "pkt_len": (280, 650),
        "syn": (1, 4),
        "ack": (20, 120),
    },
    "dns_amplification": {
        "label": "DNS Amplification Pattern",
        "protocol": 17,
        "duration_range": (50, 800),
        "fwd_pkts": (300, 1200),
        "bwd_pkts": (0, 0),
        "pkt_len": (850, 1400),
        "syn": (0, 0),
        "ack": (0, 0),
    },
    "custom_anomaly": {
        "label": "Custom Anomaly",
        "protocol": 17,
        "duration_range": (80, 1000),
        "fwd_pkts": (180, 600),
        "bwd_pkts": (0, 2),
        "pkt_len": (300, 900),
        "syn": (0, 50),
        "ack": (0, 10),
    },
}


def generate_synthetic_flows(
    scenario: str,
    count: int,
    *,
    intensity: float = 1.0,
    seed: int = 42,
) -> pd.DataFrame:
    """Generate synthetic 14-feature network flows without leaking scenario labels into features."""
    profile = SCENARIO_PROFILES.get(scenario, SCENARIO_PROFILES["normal"])
    rng = np.random.default_rng(seed)
    rows: list[dict[str, float | int]] = []

    for _ in range(count):
        dur = float(rng.uniform(*profile["duration_range"]))
        fwd_p = int(max(1, round(rng.integers(profile["fwd_pkts"][0], profile["fwd_pkts"][1] + 1) * intensity)))
        bwd_lo, bwd_hi = profile["bwd_pkts"]
        bwd_p = int(rng.integers(bwd_lo, bwd_hi + 1)) if bwd_hi > bwd_lo else int(bwd_lo)
        pkt_mean = float(rng.uniform(*profile["pkt_len"]))
        if scenario == "normal":
            # Match real CIC-DDoS2019 Benign 4-packet flow IAT/length dispersion
            fwd_p = 2
            bwd_p = 2
            pkt_std = float(rng.uniform(20.0, 42.0))
            bwd_bytes = float(fwd_p * pkt_mean * rng.uniform(1.3, 1.9))
        else:
            pkt_std = float(rng.uniform(0.0, 25.0))
            bwd_bytes = float(bwd_p * pkt_mean * 0.85)

        fwd_bytes = float(fwd_p * pkt_mean)
        dur_sec = max(dur / 1_000_000.0, 1e-6)
        total_pkts = fwd_p + bwd_p
        flow_bytes_s = (fwd_bytes + bwd_bytes) / dur_sec
        flow_pkts_s = total_pkts / dur_sec
        iat_mean = dur / max(total_pkts - 1, 1)
        if scenario == "normal":
            iat_std = iat_mean * float(rng.uniform(1.65, 1.76))
        else:
            iat_std = iat_mean * float(rng.uniform(0.15, 0.75))

        syn_lo, syn_hi = profile["syn"]
        ack_lo, ack_hi = profile["ack"]
        syn = int(rng.integers(syn_lo, syn_hi + 1)) if syn_hi > syn_lo else int(syn_lo)
        ack = int(rng.integers(ack_lo, ack_hi + 1)) if ack_hi > ack_lo else int(ack_lo)

        rows.append(
            {
                "Protocol": int(profile["protocol"]),
                "Flow Duration": round(dur, 2),
                "Total Fwd Packets": fwd_p,
                "Total Backward Packets": bwd_p,
                "Fwd Packets Length Total": round(fwd_bytes, 2),
                "Bwd Packets Length Total": round(bwd_bytes, 2),
                "Flow Bytes/s": round(flow_bytes_s, 2),
                "Flow Packets/s": round(flow_pkts_s, 2),
                "Flow IAT Mean": round(iat_mean, 2),
                "Flow IAT Std": round(iat_std, 2),
                "Packet Length Mean": round(pkt_mean, 2),
                "Packet Length Std": round(pkt_std, 2),
                "SYN Flag Count": syn,
                "ACK Flag Count": ack,
            }
        )
    return pd.DataFrame(rows, columns=MANUAL_FEATURE_NAMES)


class SimulationCenterManager:
    """Manages live and batch software-level traffic simulations powered by the ML engine."""

    def __init__(self, analysis_svc: SentinelAnalysisService, topo_store: TopologyStore) -> None:
        self.analysis_svc = analysis_svc
        self.topo_store = topo_store
        self._lock = threading.Lock()
        self._sessions: dict[str, dict[str, Any]] = {}

    def start_simulation(self, config: dict[str, Any]) -> dict[str, Any]:
        if not self.analysis_svc.engine.is_ready:
            raise RuntimeError("ML anomaly detection models are not loaded.")

        sim_id = f"sim-{uuid.uuid4().hex[:8]}"
        topology_id = config.get("topology_id")
        source_id = config.get("source_device_id")
        dest_id = config.get("destination_device_id")
        path: list[str] | None = None

        if topology_id:
            topo = self.topo_store.get(topology_id)
            if topo is None:
                raise ValueError(f"Topology '{topology_id}' not found.")
            if source_id and dest_id:
                path = find_topology_path(topo["nodes"], topo["edges"], source_id, dest_id)
                if path is None:
                    raise ValueError(
                        f"No active path between '{source_id}' and '{dest_id}' in topology '{topo['name']}'."
                    )

        total_flows = int(config.get("flow_count", 60))
        mode = str(config.get("mode", "live"))
        session: dict[str, Any] = {
            "simulation_id": sim_id,
            "created_at": datetime.now(UTC).isoformat(),
            "started_at_ts": time.perf_counter(),
            "scenario": str(config.get("scenario", "udp_flood")),
            "mode": mode,
            "total_flows": total_flows,
            "processed_flows": 0,
            "normal_count": 0,
            "anomalous_count": 0,
            "intensity": float(config.get("intensity", 1.0)),
            "seed": int(config.get("seed", 42)),
            "rate_per_sec": int(config.get("rate_per_sec", 20)),
            "topology_id": topology_id,
            "source_device_id": source_id,
            "destination_device_id": dest_id,
            "path": path or [],
            "state": "running",
            "paused": False,
            "stopped": False,
            "model_version": self.analysis_svc.engine.manual_bundle.model_version
            if self.analysis_svc.engine.manual_bundle
            else None,
            "records": [],
            "timeline": [],
            "sample_features": {},
            "analysis_id": None,
            "error": None,
        }
        with self._lock:
            self._sessions[sim_id] = session

        if mode == "batch":
            self._run_session(sim_id, chunk_delay=0.0)
        else:
            thread = threading.Thread(
                target=self._run_session, args=(sim_id, 0.25), daemon=True
            )
            thread.start()

        return self.get_status(sim_id)  # type: ignore[return-value]

    def _run_session(self, sim_id: str, chunk_delay: float) -> None:
        session = self._sessions[sim_id]
        try:
            df = generate_synthetic_flows(
                session["scenario"],
                session["total_flows"],
                intensity=session["intensity"],
                seed=session["seed"],
            )
            if not df.empty:
                session["sample_features"] = {
                    k: round(float(v), 2) for k, v in df.iloc[0].to_dict().items()
                }
            batch_size = max(5, min(20, session["rate_per_sec"] // 2 or 10))
            all_records: list[dict[str, Any]] = []

            for start in range(0, len(df), batch_size):
                while session["paused"] and not session["stopped"]:
                    time.sleep(0.1)
                if session["stopped"]:
                    break

                chunk = df.iloc[start : start + batch_size]
                res = self.analysis_svc.engine.predict_dataframe(
                    chunk, mode="manual", explain_anomalies=True
                )
                chunk_records = res["records"]
                for offset, rec in enumerate(chunk_records):
                    rec["row_index"] = start + offset
                all_records.extend(chunk_records)

                norm_c = sum(1 for r in all_records if not r["is_anomaly"])
                anom_c = sum(1 for r in all_records if r["is_anomaly"])
                avg_score = round(
                    sum(r["anomaly_score"] for r in chunk_records) / max(len(chunk_records), 1), 4
                )

                with self._lock:
                    session["processed_flows"] = len(all_records)
                    session["normal_count"] = norm_c
                    session["anomalous_count"] = anom_c
                    session["records"] = all_records
                    session["timeline"].append(
                        {
                            "step": len(session["timeline"]) + 1,
                            "processed": len(all_records),
                            "avg_score": avg_score,
                            "anomalies": sum(1 for r in chunk_records if r["is_anomaly"]),
                            "normal": sum(1 for r in chunk_records if not r["is_anomaly"]),
                        }
                    )

                if chunk_delay > 0 and start + batch_size < len(df):
                    time.sleep(chunk_delay)

            # Save completed simulation into SQLite AnalysisHistoryStore
            if all_records:
                saved = self.analysis_svc._finalize_and_save(
                    result={
                        "model_name": self.analysis_svc.engine.manual_bundle.model_name
                        if self.analysis_svc.engine.manual_bundle
                        else "Manual-Model",
                        "model_version": session["model_version"] or "1.0.0",
                        "schema_mode": "manual",
                        "detection_method": "Isolation Forest / Normal-Only ML (Simulation)",
                        "decision_threshold": 0.5,
                        "total_records": len(all_records),
                        "normal_count": session["normal_count"],
                        "anomalous_count": session["anomalous_count"],
                        "records": all_records,
                    },
                    input_type="virtual_lab" if session["topology_id"] else "simulation",
                    source_name=f"{session['scenario']} ({sim_id})",
                    preview_rows=[],
                )
                session["analysis_id"] = saved["analysis_id"]

            with self._lock:
                session["state"] = "stopped" if session["stopped"] else "completed"
        except Exception as exc:
            with self._lock:
                session["state"] = "error"
                session["error"] = str(exc)

    def pause(self, sim_id: str) -> dict[str, Any] | None:
        with self._lock:
            s = self._sessions.get(sim_id)
            if not s:
                return None
            if s["state"] == "running":
                s["paused"] = True
                s["state"] = "paused"
            return self.get_status(sim_id)

    def resume(self, sim_id: str) -> dict[str, Any] | None:
        with self._lock:
            s = self._sessions.get(sim_id)
            if not s:
                return None
            if s["state"] == "paused":
                s["paused"] = False
                s["state"] = "running"
            return self.get_status(sim_id)

    def stop(self, sim_id: str) -> dict[str, Any] | None:
        with self._lock:
            s = self._sessions.get(sim_id)
            if not s:
                return None
            s["stopped"] = True
            s["paused"] = False
            s["state"] = "stopped"
            return self.get_status(sim_id)

    def get_status(self, sim_id: str) -> dict[str, Any] | None:
        s = self._sessions.get(sim_id)
        if not s:
            return None
        elapsed = round(time.perf_counter() - s["started_at_ts"], 2)
        scores = [r["anomaly_score"] for r in s["records"]]
        flagged = [r for r in s["records"] if r.get("is_anomaly")]
        top_rec = (
            max(flagged, key=lambda r: r.get("anomaly_score", 0.0))
            if flagged
            else (s["records"][0] if s["records"] else None)
        )
        return {
            "simulation_id": s["simulation_id"],
            "created_at": s["created_at"],
            "scenario": s["scenario"],
            "mode": s["mode"],
            "state": s["state"],
            "total_flows": s["total_flows"],
            "processed_flows": s["processed_flows"],
            "normal_count": s["normal_count"],
            "anomalous_count": s["anomalous_count"],
            "avg_anomaly_score": round(sum(scores) / len(scores), 4) if scores else 0.0,
            "max_anomaly_score": round(max(scores), 4) if scores else 0.0,
            "elapsed_seconds": elapsed,
            "topology_id": s["topology_id"],
            "source_device_id": s["source_device_id"],
            "destination_device_id": s["destination_device_id"],
            "path": s["path"],
            "model_version": s["model_version"],
            "analysis_id": s["analysis_id"],
            "timeline": s["timeline"],
            "sample_features": s.get("sample_features", {}),
            "sample_explanations": top_rec.get("explanations", []) if top_rec else [],
            "sample_attack_family": top_rec.get("attack_family") if top_rec else None,
            "error": s["error"],
        }

    def get_results(self, sim_id: str) -> dict[str, Any] | None:
        status = self.get_status(sim_id)
        if not status:
            return None
        s = self._sessions[sim_id]
        return {**status, "records": s["records"]}

    def list_history(self) -> list[dict[str, Any]]:
        with self._lock:
            ids = list(reversed(list(self._sessions.keys())))
        return [self.get_status(sid) for sid in ids if self.get_status(sid) is not None]  # type: ignore[misc]

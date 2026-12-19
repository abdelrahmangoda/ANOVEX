"""SQLite persistence service for Sentinel AI analysis history."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Any


class AnalysisHistoryStore:
    """Lightweight SQLite store for saving and retrieving traffic analysis sessions."""

    def __init__(self, db_path: str | Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS analyses (
                    analysis_id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    input_type TEXT NOT NULL,
                    source_name TEXT NOT NULL,
                    model_name TEXT NOT NULL,
                    model_version TEXT NOT NULL,
                    schema_mode TEXT NOT NULL,
                    detection_method TEXT NOT NULL,
                    decision_threshold REAL NOT NULL,
                    total_records INTEGER NOT NULL,
                    normal_count INTEGER NOT NULL,
                    anomalous_count INTEGER NOT NULL,
                    anomaly_rate REAL NOT NULL,
                    summary_json TEXT NOT NULL,
                    records_json TEXT NOT NULL
                )
                """
            )

    def save(self, payload: dict[str, Any]) -> None:
        summary = {
            "attack_family_counts": payload.get("attack_family_counts", {}),
            "protocol_counts": payload.get("protocol_counts", {}),
            "score_histogram": payload.get("score_histogram", []),
            "preview_rows": payload.get("preview_rows", []),
        }
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO analyses (
                    analysis_id, created_at, input_type, source_name, model_name,
                    model_version, schema_mode, detection_method, decision_threshold,
                    total_records, normal_count, anomalous_count, anomaly_rate,
                    summary_json, records_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    payload["analysis_id"],
                    payload["created_at"],
                    payload["input_type"],
                    payload["source_name"],
                    payload["model_name"],
                    payload["model_version"],
                    payload["schema_mode"],
                    payload["detection_method"],
                    float(payload["decision_threshold"]),
                    int(payload["total_records"]),
                    int(payload["normal_count"]),
                    int(payload["anomalous_count"]),
                    float(payload["anomaly_rate"]),
                    json.dumps(summary),
                    json.dumps(payload.get("records", [])),
                ),
            )

    def list_sessions(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT analysis_id, created_at, input_type, source_name, model_name,
                       model_version, schema_mode, decision_threshold, total_records,
                       normal_count, anomalous_count, anomaly_rate, summary_json
                FROM analyses
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        results: list[dict[str, Any]] = []
        for row in rows:
            summary = json.loads(row["summary_json"])
            results.append(
                {
                    "analysis_id": row["analysis_id"],
                    "created_at": row["created_at"],
                    "input_type": row["input_type"],
                    "source_name": row["source_name"],
                    "model_name": row["model_name"],
                    "model_version": row["model_version"],
                    "schema_mode": row["schema_mode"],
                    "decision_threshold": row["decision_threshold"],
                    "total_records": row["total_records"],
                    "normal_count": row["normal_count"],
                    "anomalous_count": row["anomalous_count"],
                    "anomaly_rate": row["anomaly_rate"],
                    "attack_family_counts": summary.get("attack_family_counts", {}),
                }
            )
        return results

    def get_session(self, analysis_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM analyses WHERE analysis_id = ?", (analysis_id,)
            ).fetchone()
        if row is None:
            return None
        summary = json.loads(row["summary_json"])
        records = json.loads(row["records_json"])
        return {
            "analysis_id": row["analysis_id"],
            "created_at": row["created_at"],
            "input_type": row["input_type"],
            "source_name": row["source_name"],
            "model_name": row["model_name"],
            "model_version": row["model_version"],
            "schema_mode": row["schema_mode"],
            "detection_method": row["detection_method"],
            "decision_threshold": row["decision_threshold"],
            "total_records": row["total_records"],
            "normal_count": row["normal_count"],
            "anomalous_count": row["anomalous_count"],
            "anomaly_rate": row["anomaly_rate"],
            "attack_family_counts": summary.get("attack_family_counts", {}),
            "protocol_counts": summary.get("protocol_counts", {}),
            "score_histogram": summary.get("score_histogram", []),
            "preview_rows": summary.get("preview_rows", []),
            "records": records,
        }

    def overview_stats(self) -> dict[str, Any]:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT COUNT(*) AS sessions,
                       COALESCE(SUM(total_records), 0) AS total_flows,
                       COALESCE(SUM(normal_count), 0) AS normal_flows,
                       COALESCE(SUM(anomalous_count), 0) AS anomalous_flows
                FROM analyses
                """
            ).fetchone()
        total = int(row["total_flows"])
        normal = int(row["normal_flows"])
        anomalous = int(row["anomalous_flows"])
        return {
            "total_sessions": int(row["sessions"]),
            "total_flows": total,
            "normal_flows": normal,
            "anomalous_flows": anomalous,
            "anomaly_rate": round(anomalous / total, 4) if total > 0 else 0.0,
        }

"""Backend service orchestrating ML inference, CSV validation, and history persistence."""

from __future__ import annotations

import io
import os
import uuid
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from ai.src.data.loader import SchemaValidationError, normalize_columns
from ai.src.inference.engine import AnomalyInferenceEngine

from sentinel.services.history import AnalysisHistoryStore

MAX_CSV_BYTES = int(os.getenv("SENTINEL_MAX_CSV_BYTES", str(50 * 1024 * 1024)))  # 50 MB default
MAX_STORED_RECORDS = int(os.getenv("SENTINEL_MAX_STORED_RECORDS", "5000"))

_PROJECT_ROOT = Path(__file__).resolve().parents[3]
_MODELS_DIR = Path(os.getenv("SENTINEL_MODELS_DIR", str(_PROJECT_ROOT / "ai" / "models")))
_REPORTS_DIR = Path(os.getenv("SENTINEL_REPORTS_DIR", str(_PROJECT_ROOT / "ai" / "reports")))
_DB_PATH = Path(
    os.getenv("SENTINEL_DB_PATH", str(_PROJECT_ROOT / "backend" / "data" / "sentinel_history.db"))
)


def _build_score_histogram(scores: list[float], bins: int = 10) -> list[dict[str, Any]]:
    if not scores:
        return []
    edges = np.linspace(0.0, 1.0, bins + 1)
    counts, _ = np.histogram(np.array(scores, dtype=float), bins=edges)
    return [
        {
            "bucket": f"{edges[i]:.1f}-{edges[i + 1]:.1f}",
            "min": round(float(edges[i]), 2),
            "max": round(float(edges[i + 1]), 2),
            "count": int(counts[i]),
        }
        for i in range(bins)
    ]


class SentinelAnalysisService:
    """Singleton-friendly service binding ML inference and SQLite analysis history."""

    def __init__(
        self,
        models_dir: Path = _MODELS_DIR,
        reports_dir: Path = _REPORTS_DIR,
        db_path: Path = _DB_PATH,
    ) -> None:
        self.engine = AnomalyInferenceEngine(models_dir=models_dir, reports_dir=reports_dir)
        self.history = AnalysisHistoryStore(db_path=db_path)

    def _finalize_and_save(
        self,
        *,
        result: dict[str, Any],
        input_type: str,
        source_name: str,
        preview_rows: list[dict[str, Any]],
    ) -> dict[str, Any]:
        records = result["records"]
        total = result["total_records"]
        anomalous = result["anomalous_count"]
        attack_counts = Counter(
            rec["attack_family"] for rec in records if rec["is_anomaly"] and rec["attack_family"]
        )
        proto_map = {6: "TCP", 17: "UDP", 1: "ICMP", 0: "HOPOPT"}
        proto_counts = Counter(
            proto_map.get(rec["protocol"], f"Proto-{rec['protocol']}")
            for rec in records
            if rec.get("protocol") is not None
        )
        scores = [rec["anomaly_score"] for rec in records]

        # Cap persisted per-flow detail rows if huge CSV, while keeping full summary counts
        stored_records = records[:MAX_STORED_RECORDS]
        payload = {
            "analysis_id": f"anx-{uuid.uuid4().hex[:10]}",
            "created_at": datetime.now(UTC).isoformat(),
            "input_type": input_type,
            "source_name": source_name,
            "model_name": result["model_name"],
            "model_version": result["model_version"],
            "schema_mode": result["schema_mode"],
            "detection_method": result["detection_method"],
            "decision_threshold": result["decision_threshold"],
            "total_records": total,
            "normal_count": result["normal_count"],
            "anomalous_count": anomalous,
            "anomaly_rate": round(anomalous / total, 4) if total > 0 else 0.0,
            "attack_family_counts": dict(attack_counts),
            "protocol_counts": dict(proto_counts),
            "score_histogram": _build_score_histogram(scores),
            "preview_rows": preview_rows,
            "records": stored_records,
        }
        self.history.save(payload)
        return payload

    def analyze_manual(
        self,
        feature_dict: dict[str, float | int],
        *,
        threshold_override: float | None = None,
    ) -> dict[str, Any]:
        df = pd.DataFrame([feature_dict])
        result = self.engine.predict_dataframe(
            df, mode="manual", threshold_override=threshold_override, explain_anomalies=True
        )
        return self._finalize_and_save(
            result=result,
            input_type="manual",
            source_name="Manual Flow Entry",
            preview_rows=[feature_dict],
        )

    def analyze_csv_bytes(
        self,
        raw_bytes: bytes,
        *,
        filename: str,
        threshold_override: float | None = None,
    ) -> dict[str, Any]:
        if len(raw_bytes) == 0:
            raise SchemaValidationError("Uploaded CSV file is empty.")
        if len(raw_bytes) > MAX_CSV_BYTES:
            raise SchemaValidationError(
                f"CSV exceeds maximum allowed size of {MAX_CSV_BYTES // (1024 * 1024)} MB."
            )

        # Read in chunks to bound peak memory during parsing
        chunks: list[pd.DataFrame] = []
        try:
            reader = pd.read_csv(io.BytesIO(raw_bytes), chunksize=25_000, low_memory=False)
            for chunk in reader:
                chunks.append(normalize_columns(chunk))
        except Exception as exc:
            raise SchemaValidationError(f"Failed to parse CSV file: {exc}") from exc

        if not chunks:
            raise SchemaValidationError("Uploaded CSV contains no data rows.")

        df = pd.concat(chunks, ignore_index=True)
        if df.empty:
            raise SchemaValidationError("Uploaded CSV contains headers but zero flow rows.")

        # Build safe preview (first 5 rows, replacing NaN/Inf for JSON)
        preview_df = df.head(5).replace([np.inf, -np.inf], np.nan).fillna(0)
        preview_cols = list(preview_df.columns)[:12]
        preview_rows = preview_df[preview_cols].to_dict(orient="records")

        try:
            result = self.engine.predict_dataframe(
                df,
                mode="auto",
                threshold_override=threshold_override,
                explain_anomalies=True,
            )
        except ValueError as exc:
            raise SchemaValidationError(str(exc)) from exc

        return self._finalize_and_save(
            result=result,
            input_type="csv",
            source_name=filename,
            preview_rows=preview_rows,
        )


_service_instance: SentinelAnalysisService | None = None


def get_analysis_service() -> SentinelAnalysisService:
    global _service_instance
    if _service_instance is None:
        _service_instance = SentinelAnalysisService()
    return _service_instance

"""Reusable inference & explainability engine for Sentinel AI."""

from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING, Any

import joblib
import numpy as np
import pandas as pd

if TYPE_CHECKING:
    from ai.src.training.train import AnomalyModelBundle

UNKNOWN_ATTACK_LABEL = "Unknown Anomaly — Attack Type Not Determined"


def _normalize_anomaly_scores(
    raw_scores: np.ndarray,
    raw_threshold: float,
    score_min: float,
    score_max: float,
) -> np.ndarray:
    """Monotonically map raw Isolation Forest scores into [0, 1] with 0.5 == threshold."""
    norm = np.empty_like(raw_scores, dtype=float)
    low_mask = raw_scores <= raw_threshold
    low_span = max(raw_threshold - score_min, 1e-6)
    high_span = max(score_max - raw_threshold, 1e-6)

    norm[low_mask] = 0.5 * np.clip((raw_scores[low_mask] - score_min) / low_span, 0.0, 1.0)
    norm[~low_mask] = 0.5 + 0.5 * np.clip(
        (raw_scores[~low_mask] - raw_threshold) / high_span, 0.0, 1.0
    )
    return np.round(norm, 4)


class AnomalyInferenceEngine:
    """Loads trained Isolation Forest & Stage-2 classifier artifacts for inference."""

    def __init__(self, models_dir: str | Path, reports_dir: str | Path | None = None) -> None:
        self.models_dir = Path(models_dir)
        self.reports_dir = Path(reports_dir) if reports_dir else self.models_dir.parent / "reports"
        self.full_bundle: AnomalyModelBundle | None = None
        self.manual_bundle: AnomalyModelBundle | None = None
        self.full_classifier: dict[str, Any] | None = None
        self.manual_classifier: dict[str, Any] | None = None
        self.xgboost_path: Path = self.models_dir.parent / "notebooks" / "models" / "ddos_xgboost.joblib"
        self.xgboost_bundle: dict[str, Any] | None = None
        self.xgboost_load_error: str | None = None
        self.evaluation_report: dict[str, Any] = {}
        self.eda_report: dict[str, Any] = {}
        self.load()

    def load(self) -> None:
        full_path = self.models_dir / "full_anomaly_bundle.joblib"
        manual_path = self.models_dir / "manual_anomaly_bundle.joblib"
        full_clf_path = self.models_dir / "full_attack_classifier.joblib"
        manual_clf_path = self.models_dir / "manual_attack_classifier.joblib"

        if full_path.exists():
            self.full_bundle = joblib.load(full_path)
        if manual_path.exists():
            self.manual_bundle = joblib.load(manual_path)
        if full_clf_path.exists():
            self.full_classifier = joblib.load(full_clf_path)
        if manual_clf_path.exists():
            self.manual_classifier = joblib.load(manual_clf_path)

        if self.xgboost_path.exists():
            try:
                loaded = joblib.load(self.xgboost_path)
                if isinstance(loaded, dict) and "model" in loaded and "feature_columns" in loaded:
                    self.xgboost_bundle = loaded
                    self.xgboost_load_error = None
                else:
                    self.xgboost_bundle = None
                    self.xgboost_load_error = "Unexpected XGBoost artifact format."
            except Exception as exc:
                self.xgboost_bundle = None
                self.xgboost_load_error = f"{type(exc).__name__}: {exc}"

        eval_path = self.reports_dir / "evaluation_report.json"
        if eval_path.exists():
            self.evaluation_report = json.loads(eval_path.read_text(encoding="utf-8"))

        eda_path = self.reports_dir / "eda_report.json"
        if eda_path.exists():
            self.eda_report = json.loads(eda_path.read_text(encoding="utf-8"))

    @property
    def is_ready(self) -> bool:
        return self.full_bundle is not None and self.manual_bundle is not None

    def _explain_row(
        self,
        bundle: AnomalyModelBundle,
        row_values: pd.Series,
        *,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        """Explain unusual feature deviations relative to normal (Benign) training distribution."""
        observations: list[dict[str, Any]] = []
        prep = bundle.preprocessor
        for feat in prep.feature_names:
            val = float(row_values[feat])
            med = prep.benign_medians.get(feat, 0.0)
            iqr = prep.benign_iqrs.get(feat, 1.0)
            weight = bundle.feature_importance.get(feat, 0.01)
            z_robust = abs(val - med) / iqr
            weighted_dev = z_robust * (1.0 + weight * 10.0)
            if z_robust >= 1.5:
                direction = "above" if val > med else "below"
                observations.append(
                    {
                        "feature": feat,
                        "value": round(val, 4),
                        "normal_median": round(med, 4),
                        "deviation_score": round(float(weighted_dev), 3),
                        "direction": direction,
                        "observation": (
                            f"Unusually {'high' if direction == 'above' else 'low'} {feat} "
                            f"({val:,.2f} vs normal median {med:,.2f})"
                        ),
                    }
                )
        observations.sort(key=lambda item: item["deviation_score"], reverse=True)
        return observations[:top_k]

    def _classify_attack_family(
        self,
        clf_bundle: dict[str, Any] | None,
        X_scaled: np.ndarray,
        is_anomaly_mask: np.ndarray,
    ) -> tuple[list[str | None], list[float | None]]:
        n = len(X_scaled)
        families: list[str | None] = [None] * n
        confidences: list[float | None] = [None] * n

        if clf_bundle is None or not np.any(is_anomaly_mask):
            for idx in np.where(is_anomaly_mask)[0]:
                families[idx] = UNKNOWN_ATTACK_LABEL
            return families, confidences

        clf = clf_bundle["classifier"]
        conf_thresh = float(clf_bundle.get("confidence_threshold", 0.50))
        anom_indices = np.where(is_anomaly_mask)[0]
        probs = clf.predict_proba(X_scaled[anom_indices])
        best_idx = np.argmax(probs, axis=1)
        best_probs = probs[np.arange(len(anom_indices)), best_idx]
        classes = clf.classes_

        for pos, row_idx in enumerate(anom_indices):
            prob = float(best_probs[pos])
            confidences[row_idx] = round(prob, 4)
            if prob >= conf_thresh:
                families[row_idx] = str(classes[best_idx[pos]])
            else:
                families[row_idx] = UNKNOWN_ATTACK_LABEL

        return families, confidences

    def predict_dataframe(
        self,
        df: pd.DataFrame,
        *,
        mode: str = "auto",
        threshold_override: float | None = None,
        explain_anomalies: bool = True,
    ) -> dict[str, Any]:
        """Run anomaly detection (and stage-2 attack classification on anomalies) for a DataFrame."""
        if not self.is_ready:
            raise RuntimeError("Trained anomaly detection models are not loaded.")

        assert self.full_bundle is not None and self.manual_bundle is not None

        if mode == "manual":
            bundle = self.manual_bundle
            clf_bundle = self.manual_classifier
        elif mode == "full":
            bundle = self.full_bundle
            clf_bundle = self.full_classifier
        else:
            full_ok, _ = self.full_bundle.preprocessor.validate_columns(df)
            if full_ok:
                bundle = self.full_bundle
                clf_bundle = self.full_classifier
            else:
                manual_ok, missing = self.manual_bundle.preprocessor.validate_columns(df)
                if not manual_ok:
                    raise ValueError(
                        f"CSV does not match full (77-feature) or manual (14-feature) schema. "
                        f"Missing manual features: {missing}"
                    )
                bundle = self.manual_bundle
                clf_bundle = self.manual_classifier

        X_scaled, cleaned_df = bundle.preprocessor.transform(df)
        raw_scores = bundle.detector.anomaly_scores(X_scaled)
        norm_scores = _normalize_anomaly_scores(
            raw_scores, bundle.raw_threshold, bundle.score_min, bundle.score_max
        )

        effective_threshold = 0.5 if threshold_override is None else float(threshold_override)
        is_anomaly = norm_scores > effective_threshold

        families, confidences = self._classify_attack_family(clf_bundle, X_scaled, is_anomaly)

        records: list[dict[str, Any]] = []
        for idx in range(len(cleaned_df)):
            anom = bool(is_anomaly[idx])
            row_series = cleaned_df.iloc[idx]
            explanations = (
                self._explain_row(bundle, row_series) if (explain_anomalies and anom) else []
            )
            records.append(
                {
                    "row_index": int(idx),
                    "prediction": "Anomaly" if anom else "Normal",
                    "is_anomaly": anom,
                    "anomaly_score": float(norm_scores[idx]),
                    "raw_score": round(float(raw_scores[idx]), 6),
                    "decision_threshold": effective_threshold,
                    "attack_family": families[idx] if anom else None,
                    "classifier_confidence": confidences[idx] if anom else None,
                    "protocol": int(row_series["Protocol"]) if "Protocol" in row_series else None,
                    "flow_bytes_s": round(float(row_series["Flow Bytes/s"]), 2)
                    if "Flow Bytes/s" in row_series
                    else None,
                    "flow_packets_s": round(float(row_series["Flow Packets/s"]), 2)
                    if "Flow Packets/s" in row_series
                    else None,
                    "flow_duration": round(float(row_series["Flow Duration"]), 2)
                    if "Flow Duration" in row_series
                    else None,
                    "explanations": explanations,
                }
            )

        return {
            "model_name": bundle.model_name,
            "model_version": bundle.model_version,
            "schema_mode": bundle.schema_mode,
            "detection_method": "Isolation Forest (Normal-Only Unsupervised Anomaly Detection)",
            "decision_threshold": effective_threshold,
            "total_records": len(records),
            "normal_count": int((~is_anomaly).sum()),
            "anomalous_count": int(is_anomaly.sum()),
            "records": records,
        }

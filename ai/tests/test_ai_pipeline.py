"""Unit tests for Sentinel AI preprocessing, training, evaluation, and inference."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from ai.src.data.loader import SchemaValidationError, separate_features_and_targets
from ai.src.features.schema import MANUAL_FEATURE_NAMES
from ai.src.inference.engine import AnomalyInferenceEngine
from ai.src.preprocessing.pipeline import FlowPreprocessor
from ai.src.training.train import (
    calibrate_threshold,
    normalize_anomaly_scores,
    run_training_pipeline,
)


def _make_synthetic_dataset(n_benign: int = 80, n_attack: int = 60) -> pd.DataFrame:
    rng = np.random.default_rng(42)
    rows: list[dict[str, float | int | str]] = []
    for i in range(n_benign):
        rows.append(
            {
                "": i,
                "Protocol": 6,
                "Flow Duration": float(rng.normal(50_000, 8_000)),
                "Total Fwd Packets": int(rng.integers(4, 15)),
                "Total Backward Packets": int(rng.integers(3, 12)),
                "Fwd Packets Length Total": float(rng.normal(1200, 200)),
                "Bwd Packets Length Total": float(rng.normal(1500, 250)),
                "Flow Bytes/s": float(rng.normal(45_000, 5_000)),
                "Flow Packets/s": float(rng.normal(250, 40)),
                "Flow IAT Mean": float(rng.normal(4000, 600)),
                "Flow IAT Std": float(rng.normal(1500, 300)),
                "Packet Length Mean": float(rng.normal(180, 25)),
                "Packet Length Std": float(rng.normal(45, 10)),
                "SYN Flag Count": 1,
                "ACK Flag Count": 1,
                "Bwd PSH Flags": 0,  # zero variance
                "Label": "Benign",
                "Class": "Benign",
            }
        )
    for i in range(n_attack):
        family = "UDP" if i % 2 == 0 else "Syn"
        rows.append(
            {
                "": n_benign + i,
                "Protocol": 17 if family == "UDP" else 6,
                "Flow Duration": float(rng.normal(200, 50)),
                "Total Fwd Packets": int(rng.integers(200, 800)),
                "Total Backward Packets": 0,
                "Fwd Packets Length Total": float(rng.normal(120_000, 15_000)),
                "Bwd Packets Length Total": 0.0,
                "Flow Bytes/s": float(rng.normal(50_000_000, 5_000_000)),
                "Flow Packets/s": float(rng.normal(1_500_000, 200_000)),
                "Flow IAT Mean": float(rng.normal(5, 2)),
                "Flow IAT Std": float(rng.normal(2, 1)),
                "Packet Length Mean": float(rng.normal(512, 30)),
                "Packet Length Std": float(rng.normal(5, 2)),
                "SYN Flag Count": 0 if family == "UDP" else 500,
                "ACK Flag Count": 0,
                "Bwd PSH Flags": 0,
                "Label": family,
                "Class": "Attack",
            }
        )
    return pd.DataFrame(rows)


def test_target_columns_never_leak_into_features() -> None:
    df = _make_synthetic_dataset(10, 10)
    features, labels, classes = separate_features_and_targets(df)
    assert "Label" not in features.columns
    assert "Class" not in features.columns
    assert "" not in features.columns
    assert labels is not None and classes is not None


def test_preprocessor_handles_inf_nan_and_zero_variance() -> None:
    df = _make_synthetic_dataset(20, 0)
    df.loc[0, "Flow Bytes/s"] = np.inf
    df.loc[1, "Flow Packets/s"] = np.nan
    prep = FlowPreprocessor().fit(df)
    assert "Bwd PSH Flags" in prep.dropped_zero_variance
    assert "Bwd PSH Flags" not in prep.feature_names
    X_scaled, cleaned = prep.transform(df)
    assert np.isfinite(X_scaled).all()
    assert not cleaned.isna().any().any()


def test_preprocessor_raises_on_missing_columns() -> None:
    df = _make_synthetic_dataset(20, 0)
    prep = FlowPreprocessor().fit(df, candidate_features=MANUAL_FEATURE_NAMES)
    bad_df = df[["Protocol", "Flow Duration"]]
    with pytest.raises(SchemaValidationError, match="missing"):
        prep.transform(bad_df)


def test_score_normalization_preserves_threshold_boundary() -> None:
    y = np.array([0, 0, 0, 0, 1, 1, 1, 1])
    raw = np.array([-0.2, -0.15, -0.1, -0.05, 0.05, 0.1, 0.15, 0.2])
    thresh, s_min, s_max = calibrate_threshold(y, raw)
    norm = normalize_anomaly_scores(raw, thresh, s_min, s_max)
    assert np.array_equal(raw > thresh, norm > 0.5)
    assert (norm >= 0.0).all() and (norm <= 1.0).all()


def test_end_to_end_training_saving_and_inference(tmp_path: Path) -> None:
    df = _make_synthetic_dataset(100, 80)
    csv_path = tmp_path / "synthetic.csv"
    df.to_csv(csv_path, index=False)

    models_dir = tmp_path / "models"
    reports_dir = tmp_path / "reports"
    report = run_training_pipeline(csv_path, models_dir, reports_dir, random_state=42)

    assert (models_dir / "full_anomaly_bundle.joblib").exists()
    assert (models_dir / "manual_anomaly_bundle.joblib").exists()
    assert (reports_dir / "evaluation_report.json").exists()
    assert (reports_dir / "eda_report.json").exists()
    assert report["models"]["full_isolation_forest"]["test_metrics"]["recall"] >= 0.8

    engine = AnomalyInferenceEngine(models_dir, reports_dir)
    assert engine.is_ready

    # Test manual-schema inference on normal vs attack row
    normal_row = df[df["Class"] == "Benign"][MANUAL_FEATURE_NAMES].iloc[[0]]
    attack_row = df[df["Class"] == "Attack"][MANUAL_FEATURE_NAMES].iloc[[0]]

    res_norm = engine.predict_dataframe(normal_row, mode="manual")
    res_atk = engine.predict_dataframe(attack_row, mode="manual")
    assert res_norm["records"][0]["is_anomaly"] is False
    assert res_atk["records"][0]["is_anomaly"] is True
    assert len(res_atk["records"][0]["explanations"]) > 0

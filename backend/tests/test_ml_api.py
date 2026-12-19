"""Integration tests for Sentinel AI v1 ML analysis, history, and reporting APIs."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from ai.src.features.schema import MANUAL_FEATURE_NAMES
from ai.src.training.train import run_training_pipeline
from fastapi.testclient import TestClient

from sentinel.api.app import app
from sentinel.services import analyzer as analyzer_mod


@pytest.fixture()
def isolated_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """Train a fast synthetic model bundle into tmp_path and wire SentinelAnalysisService to it."""
    rng = np.random.default_rng(7)
    rows: list[dict[str, float | int | str]] = []
    for i in range(70):
        rows.append(
            {
                "": i,
                "Protocol": 6 if i % 2 == 0 else 17,
                "Flow Duration": float(rng.normal(50_000, 7_000)),
                "Total Fwd Packets": int(rng.integers(5, 15)),
                "Total Backward Packets": int(rng.integers(4, 12)),
                "Fwd Packets Length Total": float(rng.normal(1200, 200)),
                "Bwd Packets Length Total": float(rng.normal(1400, 200)),
                "Flow Bytes/s": float(rng.normal(40_000, 4_000)),
                "Flow Packets/s": float(rng.normal(220, 30)),
                "Flow IAT Mean": float(rng.normal(4000, 500)),
                "Flow IAT Std": float(rng.normal(1500, 250)),
                "Packet Length Mean": float(rng.normal(180, 20)),
                "Packet Length Std": float(rng.normal(40, 8)),
                "SYN Flag Count": 1 if i % 3 == 0 else 0,
                "ACK Flag Count": 1 if i % 4 == 0 else 0,
                "Extra Zero Col": 0,
                "Label": "Benign",
                "Class": "Benign",
            }
        )
    for i in range(50):
        rows.append(
            {
                "": 70 + i,
                "Protocol": 17,
                "Flow Duration": float(rng.normal(150, 30)),
                "Total Fwd Packets": int(rng.integers(300, 700)),
                "Total Backward Packets": 0,
                "Fwd Packets Length Total": float(rng.normal(150_000, 10_000)),
                "Bwd Packets Length Total": 0.0,
                "Flow Bytes/s": float(rng.normal(80_000_000, 5_000_000)),
                "Flow Packets/s": float(rng.normal(2_000_000, 200_000)),
                "Flow IAT Mean": float(rng.normal(4, 1)),
                "Flow IAT Std": float(rng.normal(2, 0.5)),
                "Packet Length Mean": float(rng.normal(512, 20)),
                "Packet Length Std": float(rng.normal(4, 1)),
                "SYN Flag Count": 0,
                "ACK Flag Count": 0,
                "Extra Zero Col": 0,
                "Label": "UDP",
                "Class": "Attack",
            }
        )
    csv_path = tmp_path / "train.csv"
    pd.DataFrame(rows).to_csv(csv_path, index=False)

    models_dir = tmp_path / "models"
    reports_dir = tmp_path / "reports"
    db_path = tmp_path / "history.db"
    run_training_pipeline(csv_path, models_dir, reports_dir, random_state=7)

    svc = analyzer_mod.SentinelAnalysisService(
        models_dir=models_dir, reports_dir=reports_dir, db_path=db_path
    )
    monkeypatch.setattr(analyzer_mod, "_service_instance", svc)
    return TestClient(app)


def test_topology_and_model_status(isolated_client: TestClient) -> None:
    topo = isolated_client.get("/topology")
    assert topo.status_code == 200
    assert len(topo.json()["devices"]) == 3

    status = isolated_client.get("/api/v1/models/status")
    assert status.status_code == 200
    data = status.json()
    assert data["ready"] is True
    assert data["manual_model"]["feature_count"] == 14


def test_manual_analysis_and_history_export(isolated_client: TestClient) -> None:
    attack_payload = {
        "protocol": 17,
        "flow_duration": 120.0,
        "total_fwd_packets": 500,
        "total_backward_packets": 0,
        "fwd_packets_length_total": 150000.0,
        "bwd_packets_length_total": 0.0,
        "flow_bytes_s": 80000000.0,
        "flow_packets_s": 2000000.0,
        "flow_iat_mean": 4.0,
        "flow_iat_std": 2.0,
        "packet_length_mean": 512.0,
        "packet_length_std": 4.0,
        "syn_flag_count": 0,
        "ack_flag_count": 0,
    }
    resp = isolated_client.post("/api/v1/analyze/manual", json=attack_payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["total_records"] == 1
    assert body["anomalous_count"] == 1
    assert body["records"][0]["is_anomaly"] is True
    assert body["records"][0]["explanations"]

    analysis_id = body["analysis_id"]
    hist = isolated_client.get("/api/v1/analysis")
    assert hist.status_code == 200
    assert any(item["analysis_id"] == analysis_id for item in hist.json()["items"])

    detail = isolated_client.get(f"/api/v1/analysis/{analysis_id}")
    assert detail.status_code == 200
    assert detail.json()["analysis_id"] == analysis_id

    pdf_resp = isolated_client.get(f"/api/v1/analysis/{analysis_id}/export?format=pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content[:4] == b"%PDF"

    csv_resp = isolated_client.get(f"/api/v1/analysis/{analysis_id}/export?format=csv")
    assert csv_resp.status_code == 200
    assert "anomaly_score" in csv_resp.text


def test_csv_analysis_and_validation_errors(isolated_client: TestClient) -> None:
    df = pd.DataFrame(
        [
            {
                "Protocol": 6,
                "Flow Duration": 50000,
                "Total Fwd Packets": 8,
                "Total Backward Packets": 6,
                "Fwd Packets Length Total": 1200,
                "Bwd Packets Length Total": 1400,
                "Flow Bytes/s": 40000,
                "Flow Packets/s": 220,
                "Flow IAT Mean": 4000,
                "Flow IAT Std": 1500,
                "Packet Length Mean": 180,
                "Packet Length Std": 40,
                "SYN Flag Count": 1,
                "ACK Flag Count": 1,
            },
            {
                "Protocol": 17,
                "Flow Duration": 140,
                "Total Fwd Packets": 550,
                "Total Backward Packets": 0,
                "Fwd Packets Length Total": 155000,
                "Bwd Packets Length Total": 0,
                "Flow Bytes/s": 82000000,
                "Flow Packets/s": 2100000,
                "Flow IAT Mean": 4,
                "Flow IAT Std": 2,
                "Packet Length Mean": 512,
                "Packet Length Std": 4,
                "SYN Flag Count": 0,
                "ACK Flag Count": 0,
            },
        ],
        columns=MANUAL_FEATURE_NAMES,
    )
    csv_bytes = df.to_csv(index=False).encode("utf-8")
    resp = isolated_client.post(
        "/api/v1/analyze/csv",
        files={"file": ("sample_flows.csv", csv_bytes, "text/csv")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_records"] == 2
    assert data["anomalous_count"] == 1
    assert data["normal_count"] == 1

    # Invalid extension
    bad_ext = isolated_client.post(
        "/api/v1/analyze/csv",
        files={"file": ("evil.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400

    # Missing required columns
    bad_cols = isolated_client.post(
        "/api/v1/analyze/csv",
        files={"file": ("bad.csv", b"col_a,col_b\n1,2\n", "text/csv")},
    )
    assert bad_cols.status_code == 422

    # Analytics overview & metrics
    ov = isolated_client.get("/api/v1/analytics/overview")
    assert ov.status_code == 200
    assert ov.json()["total_flows"] >= 2

    metrics = isolated_client.get("/api/v1/models/metrics")
    assert metrics.status_code == 200
    assert "evaluation" in metrics.json()

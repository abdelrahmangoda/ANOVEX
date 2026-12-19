"""PDF and CSV report generation for Sentinel AI analysis sessions."""

from __future__ import annotations

import csv
import io
from typing import Any

from fpdf import FPDF


def _ascii_safe(text: object) -> str:
    """Sanitize text for standard PDF built-in fonts (latin-1 safe)."""
    return str(text).encode("latin-1", errors="replace").decode("latin-1")


def generate_csv_export(session: dict[str, Any]) -> str:
    """Export per-flow analysis records as CSV text."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "row_index",
            "prediction",
            "is_anomaly",
            "anomaly_score",
            "raw_score",
            "decision_threshold",
            "attack_family",
            "classifier_confidence",
            "protocol",
            "flow_duration",
            "flow_bytes_s",
            "flow_packets_s",
            "top_observation",
        ]
    )
    for rec in session.get("records", []):
        exps = rec.get("explanations") or []
        top_obs = exps[0]["observation"] if exps else ""
        writer.writerow(
            [
                rec.get("row_index"),
                rec.get("prediction"),
                rec.get("is_anomaly"),
                rec.get("anomaly_score"),
                rec.get("raw_score"),
                rec.get("decision_threshold"),
                rec.get("attack_family") or "",
                rec.get("classifier_confidence") or "",
                rec.get("protocol") or "",
                rec.get("flow_duration") or "",
                rec.get("flow_bytes_s") or "",
                rec.get("flow_packets_s") or "",
                top_obs,
            ]
        )
    return buf.getvalue()


def generate_pdf_report(
    session: dict[str, Any],
    model_eval: dict[str, Any] | None = None,
) -> bytes:
    """Generate a structured PDF security analysis report using fpdf2."""
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # Header
    pdf.set_fill_color(15, 23, 42)
    pdf.rect(0, 0, 210, 32, "F")
    pdf.set_text_color(56, 189, 248)
    pdf.set_font("Helvetica", "B", 18)
    pdf.set_xy(12, 8)
    pdf.cell(0, 8, "ANOVEX - Network Anomaly Intelligence Report")
    pdf.set_text_color(203, 213, 225)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_xy(12, 18)
    pdf.cell(
        0,
        6,
        _ascii_safe(
            f"Analysis ID: {session['analysis_id']}  |  Timestamp: {session['created_at']}"
        ),
    )

    pdf.set_text_color(15, 23, 42)
    pdf.set_y(40)

    # Overview Section
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, "1. Analysis Overview & Model Configuration", ln=True)
    pdf.set_font("Helvetica", "", 10)
    overview_lines = [
        f"Input Type: {session['input_type']}   |   Source: {session['source_name']}",
        f"Detection Model: {session['model_name']} (v{session['model_version']}, {session['schema_mode']} schema)",
        f"Method: {session['detection_method']}",
        f"Normalized Decision Threshold: {session['decision_threshold']} (scores > threshold are flagged as Anomaly)",
        f"Total Flows: {session['total_records']}  |  Normal: {session['normal_count']}  |  Anomalous: {session['anomalous_count']}  |  Anomaly Rate: {session['anomaly_rate'] * 100:.2f}%",
    ]
    for line in overview_lines:
        pdf.cell(0, 6, _ascii_safe(line), ln=True)

    pdf.ln(4)

    # Attack Family Distribution
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, "2. Stage-2 Attack Family Breakdown (Anomalous Flows Only)", ln=True)
    pdf.set_font("Helvetica", "", 10)
    families = session.get("attack_family_counts") or {}
    if not families:
        pdf.cell(0, 6, "No anomalous flows detected in this session.", ln=True)
    else:
        for fam, count in sorted(families.items(), key=lambda x: x[1], reverse=True):
            pdf.cell(0, 6, _ascii_safe(f"  - {fam}: {count} flow(s)"), ln=True)

    pdf.ln(4)

    # Top Suspicious Flows
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, "3. Top Suspicious Flows & Explainability Observations", ln=True)
    pdf.set_font("Helvetica", "", 9)
    anomalies = sorted(
        [r for r in session.get("records", []) if r.get("is_anomaly")],
        key=lambda r: r.get("anomaly_score", 0.0),
        reverse=True,
    )[:15]
    if not anomalies:
        pdf.cell(0, 6, "No suspicious flows above the decision threshold.", ln=True)
    else:
        for rec in anomalies:
            fam = rec.get("attack_family") or "Unknown Anomaly"
            exps = rec.get("explanations") or []
            obs = exps[0]["observation"] if exps else "No major single-feature deviation recorded."
            pdf.multi_cell(
                0,
                5,
                _ascii_safe(
                    f"Row #{rec['row_index']} | Score: {rec['anomaly_score']:.4f} | "
                    f"Stage-2 Family: {fam} | {obs}"
                ),
            )

    pdf.ln(4)

    # Model Evaluation Context
    if model_eval:
        pdf.set_font("Helvetica", "B", 13)
        pdf.cell(0, 8, "4. Benchmark Model Evaluation (Held-Out CIC-DDoS2019 Test Set)", ln=True)
        pdf.set_font("Helvetica", "", 10)
        key = (
            "manual_isolation_forest"
            if session["schema_mode"] == "manual"
            else "full_isolation_forest"
        )
        tm = model_eval.get("models", {}).get(key, {}).get("test_metrics", {})
        if tm:
            pdf.cell(
                0,
                6,
                _ascii_safe(
                    f"Precision: {tm.get('precision')}  |  Recall: {tm.get('recall')}  |  "
                    f"F1-Score: {tm.get('f1_score')}  |  FPR: {tm.get('false_positive_rate')}  |  ROC-AUC: {tm.get('roc_auc')}"
                ),
                ln=True,
            )

    pdf.ln(4)
    pdf.set_font("Helvetica", "I", 9)
    pdf.multi_cell(
        0,
        5,
        _ascii_safe(
            "Technical Interpretation: Anomaly scores are derived from a normal-only Isolation Forest "
            "and indicate deviation from benign CIC-DDoS2019 traffic patterns (not calibrated attack probabilities). "
            "Feature observations reflect statistical deviations from benign medians and do not by themselves prove root cause."
        ),
    )
    return bytes(pdf.output())

"""Version 1 API routes for Sentinel AI DDoS Anomaly Detection Platform."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from ai.src.data.loader import SchemaValidationError
from ai.src.features.schema import MANUAL_FEATURES
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response

from sentinel.schemas.analysis import AnalysisResponse, ManualFlowRequest
from sentinel.services.analyzer import get_analysis_service
from sentinel.services.reporting import generate_csv_export, generate_pdf_report

router = APIRouter(prefix="/api/v1", tags=["Sentinel AI v1"])


@router.get("/models/status")
def get_model_status() -> dict[str, Any]:
    svc = get_analysis_service()
    eval_report = svc.engine.evaluation_report
    return {
        "ready": svc.engine.is_ready,
        "full_model": {
            "loaded": svc.engine.full_bundle is not None,
            "name": svc.engine.full_bundle.model_name if svc.engine.full_bundle else None,
            "version": svc.engine.full_bundle.model_version if svc.engine.full_bundle else None,
            "feature_count": len(svc.engine.full_bundle.preprocessor.feature_names)
            if svc.engine.full_bundle
            else 0,
            "normalized_threshold": 0.5,
        },
        "manual_model": {
            "loaded": svc.engine.manual_bundle is not None,
            "name": svc.engine.manual_bundle.model_name if svc.engine.manual_bundle else None,
            "version": svc.engine.manual_bundle.model_version if svc.engine.manual_bundle else None,
            "feature_count": len(svc.engine.manual_bundle.preprocessor.feature_names)
            if svc.engine.manual_bundle
            else 0,
            "normalized_threshold": 0.5,
        },
        "attack_classifier_loaded": svc.engine.full_classifier is not None,
        "xgboost_supervised_model": {
            "artifact_present": svc.engine.xgboost_path.exists(),
            "loaded": svc.engine.xgboost_bundle is not None,
            "feature_count": len(svc.engine.xgboost_bundle.get("feature_columns", []))
            if svc.engine.xgboost_bundle
            else 0,
            "load_error": svc.engine.xgboost_load_error,
        },
        "dataset": eval_report.get("dataset", {}),
    }


@router.get("/models/metrics")
def get_model_metrics() -> dict[str, Any]:
    svc = get_analysis_service()
    if not svc.engine.evaluation_report:
        raise HTTPException(status_code=404, detail="Evaluation report not available yet.")
    return {
        "evaluation": svc.engine.evaluation_report,
        "eda": svc.engine.eda_report,
    }


@router.get("/models/manual-schema")
def get_manual_schema() -> dict[str, Any]:
    return {"features": MANUAL_FEATURES}


@router.post("/analyze/manual", response_model=AnalysisResponse)
def analyze_manual(request: ManualFlowRequest) -> dict[str, Any]:
    svc = get_analysis_service()
    if not svc.engine.is_ready:
        raise HTTPException(status_code=503, detail="ML anomaly detection models are not loaded.")
    try:
        return svc.analyze_manual(
            request.to_feature_dict(), threshold_override=request.threshold_override
        )
    except SchemaValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/analyze/csv", response_model=AnalysisResponse)
async def analyze_csv(
    file: UploadFile = File(...),
    threshold_override: float | None = Form(default=None),
) -> dict[str, Any]:
    svc = get_analysis_service()
    if not svc.engine.is_ready:
        raise HTTPException(status_code=503, detail="ML anomaly detection models are not loaded.")
    filename = Path(file.filename or "upload.csv").name
    if not filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are supported.")
    if threshold_override is not None and not (0.05 <= threshold_override <= 0.95):
        raise HTTPException(
            status_code=422, detail="threshold_override must be between 0.05 and 0.95."
        )
    raw_bytes = await file.read()
    try:
        return svc.analyze_csv_bytes(
            raw_bytes, filename=filename, threshold_override=threshold_override
        )
    except SchemaValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/analysis")
def list_analyses(limit: int = Query(default=50, ge=1, le=200)) -> dict[str, Any]:
    svc = get_analysis_service()
    return {"items": svc.history.list_sessions(limit=limit)}


@router.get("/analysis/{analysis_id}", response_model=AnalysisResponse)
def get_analysis(analysis_id: str) -> dict[str, Any]:
    svc = get_analysis_service()
    session = svc.history.get_session(analysis_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Analysis session not found.")
    return session


@router.get("/analysis/{analysis_id}/export")
def export_analysis(
    analysis_id: str,
    format: str = Query(default="pdf", pattern="^(pdf|csv)$"),
) -> Response:
    svc = get_analysis_service()
    session = svc.history.get_session(analysis_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Analysis session not found.")

    if format == "csv":
        csv_text = generate_csv_export(session)
        return Response(
            content=csv_text,
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{analysis_id}.csv"'},
        )

    pdf_bytes = generate_pdf_report(session, model_eval=svc.engine.evaluation_report)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{analysis_id}.pdf"'},
    )


@router.get("/analytics/overview")
def get_analytics_overview() -> dict[str, Any]:
    svc = get_analysis_service()
    stats = svc.history.overview_stats()
    recent = svc.history.list_sessions(limit=8)
    return {
        **stats,
        "recent_analyses": recent,
        "model_ready": svc.engine.is_ready,
        "model_version": svc.engine.full_bundle.model_version if svc.engine.full_bundle else None,
    }


@router.get("/analytics/distribution")
def get_analytics_distribution() -> dict[str, Any]:
    svc = get_analysis_service()
    sessions = svc.history.list_sessions(limit=50)
    attack_totals: dict[str, int] = {}
    for s in sessions:
        for fam, count in (s.get("attack_family_counts") or {}).items():
            attack_totals[fam] = attack_totals.get(fam, 0) + int(count)
    return {
        "attack_family_distribution": [
            {"family": k, "count": v}
            for k, v in sorted(attack_totals.items(), key=lambda x: x[1], reverse=True)
        ],
        "dataset_eda": svc.engine.eda_report,
    }

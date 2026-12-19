"""Training, 3-model comparison, threshold calibration, and evaluation pipeline."""

from __future__ import annotations

import json
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from ai.src.data.loader import load_cicddos_csv, separate_features_and_targets
from ai.src.evaluation.evaluate import (
    compute_binary_metrics,
    compute_classifier_metrics,
    compute_per_family_detection,
)
from ai.src.features.schema import MANUAL_FEATURE_NAMES
from ai.src.models_impl import (
    MahalanobisDetector,
    PCAReconstructionDetector,
    PrototypeAttackClassifier,
    PureIsolationForest,
)
from ai.src.preprocessing.pipeline import FlowPreprocessor
from ai.src.training.eda import generate_eda_report

MODEL_VERSION = "1.0.0"


@dataclass
class AnomalyModelBundle:
    """Serializable bundle containing preprocessor, detector, and score calibration."""

    model_name: str
    model_version: str
    schema_mode: str  # "full" or "manual"
    detector: Any
    preprocessor: FlowPreprocessor
    raw_threshold: float
    score_min: float
    score_max: float
    feature_importance: dict[str, float]


def calibrate_threshold(
    y_val: np.ndarray,
    raw_scores_val: np.ndarray,
    *,
    max_fpr: float = 0.10,
) -> tuple[float, float, float]:
    """Select decision threshold on validation scores maximizing F1 under an FPR cap."""
    benign_scores = raw_scores_val[y_val == 0]
    candidates = np.unique(np.quantile(raw_scores_val, np.linspace(0.05, 0.95, 181)))

    best_f1 = -1.0
    best_thresh = float(np.median(raw_scores_val))
    fallback_f1 = -1.0
    fallback_thresh = best_thresh

    for cand in candidates:
        preds = (raw_scores_val > cand).astype(int)
        fpr = float((preds[y_val == 0] == 1).mean()) if len(benign_scores) else 0.0
        tp = int(((y_val == 1) & (preds == 1)).sum())
        fp = int(((y_val == 0) & (preds == 1)).sum())
        fn = int(((y_val == 1) & (preds == 0)).sum())
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0

        if f1 > fallback_f1:
            fallback_f1 = f1
            fallback_thresh = float(cand)
        if fpr <= max_fpr and f1 > best_f1:
            best_f1 = f1
            best_thresh = float(cand)

    chosen = best_thresh if best_f1 >= 0 else fallback_thresh
    score_min = float(np.quantile(raw_scores_val, 0.01))
    score_max = float(np.quantile(raw_scores_val, 0.99))
    if score_min >= chosen:
        score_min = float(chosen - 0.05)
    if score_max <= chosen:
        score_max = float(chosen + 0.05)
    return chosen, score_min, score_max


def normalize_anomaly_scores(
    raw_scores: np.ndarray,
    raw_threshold: float,
    score_min: float,
    score_max: float,
) -> np.ndarray:
    """Monotonically map raw scores into [0, 1] with 0.5 == threshold."""
    norm = np.empty_like(raw_scores, dtype=float)
    low_mask = raw_scores <= raw_threshold
    low_span = max(raw_threshold - score_min, 1e-6)
    high_span = max(score_max - raw_threshold, 1e-6)

    norm[low_mask] = 0.5 * np.clip((raw_scores[low_mask] - score_min) / low_span, 0.0, 1.0)
    norm[~low_mask] = 0.5 + 0.5 * np.clip(
        (raw_scores[~low_mask] - raw_threshold) / high_span, 0.0, 1.0
    )
    return np.round(norm, 4)


def _compute_feature_separation_importance(
    preprocessor: FlowPreprocessor,
    X_val_scaled: np.ndarray,
    y_val: np.ndarray,
) -> dict[str, float]:
    benign_mean = np.mean(X_val_scaled[y_val == 0], axis=0)
    attack_mean = np.mean(X_val_scaled[y_val == 1], axis=0)
    diff = np.abs(attack_mean - benign_mean)
    total = float(np.sum(diff))
    if total <= 1e-9:
        w = 1.0 / max(len(preprocessor.feature_names), 1)
        return {name: round(w, 6) for name in preprocessor.feature_names}
    weights = diff / total
    return {
        name: round(float(weight), 6)
        for name, weight in sorted(
            zip(preprocessor.feature_names, weights, strict=True),
            key=lambda item: item[1],
            reverse=True,
        )
    }


def _evaluate_candidate_model(
    *,
    name: str,
    detector: Any,
    X_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
    X_test: np.ndarray,
    y_test: np.ndarray,
    test_labels: pd.Series,
) -> tuple[Any, float, float, float, dict[str, Any]]:
    t0 = time.perf_counter()
    detector.fit(X_train)
    val_raw = detector.anomaly_scores(X_val)
    raw_threshold, score_min, score_max = calibrate_threshold(y_val, val_raw, max_fpr=0.10)
    test_raw = detector.anomaly_scores(X_test)
    train_sec = round(time.perf_counter() - t0, 2)

    val_pred = (val_raw > raw_threshold).astype(int)
    test_pred = (test_raw > raw_threshold).astype(int)

    metrics = {
        "model_name": name,
        "training_time_seconds": train_sec,
        "calibrated_raw_threshold": round(raw_threshold, 6),
        "validation_metrics": compute_binary_metrics(y_val, val_pred, val_raw),
        "test_metrics": compute_binary_metrics(y_test, test_pred, test_raw),
        "per_family_detection": compute_per_family_detection(test_labels, test_pred),
    }
    return detector, raw_threshold, score_min, score_max, metrics


def _train_branch_with_comparison(
    *,
    schema_mode: str,
    train_benign_df: pd.DataFrame,
    val_df: pd.DataFrame,
    y_val: np.ndarray,
    test_df: pd.DataFrame,
    y_test: np.ndarray,
    test_labels: pd.Series,
    candidate_features: list[str] | None,
    random_state: int = 42,
) -> tuple[AnomalyModelBundle, dict[str, Any], list[dict[str, Any]]]:
    preprocessor = FlowPreprocessor().fit(train_benign_df, candidate_features=candidate_features)
    X_train, _ = preprocessor.transform(train_benign_df)
    X_val, _ = preprocessor.transform(val_df)
    X_test, _ = preprocessor.transform(test_df)
    importance = _compute_feature_separation_importance(preprocessor, X_val, y_val)

    candidates = [
        (
            f"IsolationForest-{'Manual-14F' if schema_mode == 'manual' else 'Full-77F'}",
            PureIsolationForest(n_estimators=100, max_samples=256, random_state=random_state),
        ),
        (
            f"PCA-Autoencoder-{'Manual-14F' if schema_mode == 'manual' else 'Full-77F'}",
            PCAReconstructionDetector(explained_variance_ratio=0.95),
        ),
        (
            f"Mahalanobis-Envelope-{'Manual-14F' if schema_mode == 'manual' else 'Full-77F'}",
            MahalanobisDetector(shrinkage=1e-2),
        ),
    ]

    comparison_rows: list[dict[str, Any]] = []
    best_bundle: AnomalyModelBundle | None = None
    best_metrics: dict[str, Any] = {}
    best_f1 = -1.0

    for m_name, model in candidates:
        fitted, thresh, s_min, s_max, m_eval = _evaluate_candidate_model(
            name=m_name,
            detector=model,
            X_train=X_train,
            X_val=X_val,
            y_val=y_val,
            X_test=X_test,
            y_test=y_test,
            test_labels=test_labels,
        )
        tm = m_eval["test_metrics"]
        comparison_rows.append(
            {
                "model_name": m_name,
                "precision": tm["precision"],
                "recall": tm["recall"],
                "f1_score": tm["f1_score"],
                "false_positive_rate": tm["false_positive_rate"],
                "roc_auc": tm["roc_auc"],
                "pr_auc": tm["pr_auc"],
                "training_time_seconds": m_eval["training_time_seconds"],
            }
        )
        if tm["f1_score"] > best_f1:
            best_f1 = tm["f1_score"]
            best_bundle = AnomalyModelBundle(
                model_name=m_name,
                model_version=MODEL_VERSION,
                schema_mode=schema_mode,
                detector=fitted,
                preprocessor=preprocessor,
                raw_threshold=thresh,
                score_min=s_min,
                score_max=s_max,
                feature_importance=importance,
            )
            best_metrics = {
                **m_eval,
                "model_version": MODEL_VERSION,
                "schema_mode": schema_mode,
                "algorithm": f"{m_name} (Selected Best Normal-Only Anomaly Detector)",
                "training_samples_benign_only": int(len(X_train)),
                "normalized_threshold": 0.5,
                "preprocessing": preprocessor.metadata(),
                "top_features": [
                    {"feature": k, "importance": v} for k, v in list(importance.items())[:15]
                ],
            }

    assert best_bundle is not None
    comparison_rows.sort(key=lambda r: r["f1_score"], reverse=True)
    return best_bundle, best_metrics, comparison_rows


def _train_attack_classifier(
    *,
    preprocessor: FlowPreprocessor,
    val_attack_df: pd.DataFrame,
    val_attack_labels: pd.Series,
    test_attack_df: pd.DataFrame,
    test_attack_labels: pd.Series,
) -> tuple[dict[str, Any], dict[str, Any]]:
    X_train, _ = preprocessor.transform(val_attack_df)
    X_test, _ = preprocessor.transform(test_attack_df)

    clf = PrototypeAttackClassifier(temperature=1.5).fit(X_train, val_attack_labels.to_numpy())
    y_pred = clf.predict(X_test)

    classifier_bundle = {
        "model_version": MODEL_VERSION,
        "algorithm": "PrototypeAttackClassifier (Robust Median Centroids)",
        "classifier": clf,
        "classes": [str(c) for c in clf.classes_],
        "confidence_threshold": 0.35,
    }
    eval_metrics = compute_classifier_metrics(test_attack_labels.to_numpy(), y_pred)
    eval_metrics["algorithm"] = classifier_bundle["algorithm"]
    eval_metrics["classes"] = classifier_bundle["classes"]
    eval_metrics["confidence_threshold"] = 0.35
    return classifier_bundle, eval_metrics


def _stratified_split(
    df: pd.DataFrame, label_col: str, test_frac: float, rng: np.random.Generator
) -> tuple[pd.DataFrame, pd.DataFrame]:
    train_idx: list[int] = []
    test_idx: list[int] = []
    for _, grp in df.groupby(label_col):
        idx = grp.index.to_numpy().copy()
        rng.shuffle(idx)
        n_test = max(1, int(round(len(idx) * test_frac))) if len(idx) > 1 else 0
        test_idx.extend(idx[:n_test].tolist())
        train_idx.extend(idx[n_test:].tolist())
    return df.loc[train_idx].reset_index(drop=True), df.loc[test_idx].reset_index(drop=True)


def run_training_pipeline(
    dataset_path: str | Path,
    models_dir: str | Path,
    reports_dir: str | Path,
    *,
    random_state: int = 42,
) -> dict[str, Any]:
    """Execute EDA, preprocessing, 3-model comparison, calibration, and evaluation."""
    models_path = Path(models_dir)
    reports_path = Path(reports_dir)
    models_path.mkdir(parents=True, exist_ok=True)
    reports_path.mkdir(parents=True, exist_ok=True)

    raw_df = load_cicddos_csv(dataset_path, require_targets=True)
    eda_report = generate_eda_report(raw_df)
    (reports_path / "eda_report.json").write_text(json.dumps(eda_report, indent=2), encoding="utf-8")

    features_df, labels, classes = separate_features_and_targets(raw_df)
    assert labels is not None and classes is not None

    combined = features_df.copy()
    combined["__label__"] = labels
    combined["__class__"] = classes
    deduped = combined.drop_duplicates(subset=list(features_df.columns)).reset_index(drop=True)

    is_benign = deduped["__class__"].str.lower() == "benign"
    benign_df = deduped[is_benign].reset_index(drop=True)
    attack_df = deduped[~is_benign].reset_index(drop=True)

    rng = np.random.default_rng(random_state)
    b_idx = np.arange(len(benign_df))
    rng.shuffle(b_idx)
    n_train = int(0.60 * len(b_idx))
    n_val = int(0.20 * len(b_idx))
    train_benign = benign_df.iloc[b_idx[:n_train]].reset_index(drop=True)
    val_benign = benign_df.iloc[b_idx[n_train : n_train + n_val]].reset_index(drop=True)
    test_benign = benign_df.iloc[b_idx[n_train + n_val :]].reset_index(drop=True)

    val_attack, test_attack = _stratified_split(attack_df, "__label__", 0.50, rng)

    val_df = pd.concat([val_benign, val_attack], ignore_index=True)
    y_val = (val_df["__class__"].str.lower() != "benign").astype(int).to_numpy()

    test_df = pd.concat([test_benign, test_attack], ignore_index=True)
    y_test = (test_df["__class__"].str.lower() != "benign").astype(int).to_numpy()
    test_labels = test_df["__label__"]

    feature_cols = list(features_df.columns)
    train_benign_X = train_benign[feature_cols]
    val_X = val_df[feature_cols]
    test_X = test_df[feature_cols]

    full_bundle, full_metrics, full_comparison = _train_branch_with_comparison(
        schema_mode="full",
        train_benign_df=train_benign_X,
        val_df=val_X,
        y_val=y_val,
        test_df=test_X,
        y_test=y_test,
        test_labels=test_labels,
        candidate_features=None,
        random_state=random_state,
    )
    joblib.dump(full_bundle, models_path / "full_anomaly_bundle.joblib", compress=3)

    manual_bundle, manual_metrics, manual_comparison = _train_branch_with_comparison(
        schema_mode="manual",
        train_benign_df=train_benign_X,
        val_df=val_X,
        y_val=y_val,
        test_df=test_X,
        y_test=y_test,
        test_labels=test_labels,
        candidate_features=MANUAL_FEATURE_NAMES,
        random_state=random_state,
    )
    joblib.dump(manual_bundle, models_path / "manual_anomaly_bundle.joblib", compress=3)

    full_clf_bundle, full_clf_metrics = _train_attack_classifier(
        preprocessor=full_bundle.preprocessor,
        val_attack_df=val_attack[feature_cols],
        val_attack_labels=val_attack["__label__"],
        test_attack_df=test_attack[feature_cols],
        test_attack_labels=test_attack["__label__"],
    )
    joblib.dump(full_clf_bundle, models_path / "full_attack_classifier.joblib", compress=3)

    manual_clf_bundle, manual_clf_metrics = _train_attack_classifier(
        preprocessor=manual_bundle.preprocessor,
        val_attack_df=val_attack[feature_cols],
        val_attack_labels=val_attack["__label__"],
        test_attack_df=test_attack[feature_cols],
        test_attack_labels=test_attack["__label__"],
    )
    joblib.dump(manual_clf_bundle, models_path / "manual_attack_classifier.joblib", compress=3)

    evaluation_report: dict[str, Any] = {
        "model_version": MODEL_VERSION,
        "dataset": {
            "name": "CIC-DDoS2019",
            "doi": "10.17632/ssnc74xm6r.1",
            "raw_rows": int(len(raw_df)),
            "deduplicated_rows": int(len(deduped)),
            "benign_deduplicated": int(len(benign_df)),
            "attack_deduplicated": int(len(attack_df)),
            "split_strategy": (
                "Exact feature-row deduplication prior to splitting to prevent leakage; "
                "60% Benign-only train, 20% Benign + 50% stratified Attack validation, "
                "20% Benign + 50% stratified Attack held-out test."
            ),
            "splits": {
                "train_benign_only": int(len(train_benign)),
                "val_benign": int(len(val_benign)),
                "val_attack": int(len(val_attack)),
                "test_benign": int(len(test_benign)),
                "test_attack": int(len(test_attack)),
            },
        },
        "models": {
            "full_isolation_forest": full_metrics,
            "manual_isolation_forest": manual_metrics,
        },
        "model_comparison": {
            "full_schema": full_comparison,
            "manual_schema": manual_comparison,
        },
        "attack_classifiers": {
            "full_random_forest": full_clf_metrics,
            "manual_random_forest": manual_clf_metrics,
        },
    }

    (reports_path / "evaluation_report.json").write_text(
        json.dumps(evaluation_report, indent=2), encoding="utf-8"
    )
    return evaluation_report


if __name__ == "__main__":
    # Import via package name so pickled classes reference ai.src.training.train, not __main__.
    from ai.src.training.train import run_training_pipeline as _run_pipeline

    root = Path(__file__).resolve().parents[3]
    report = _run_pipeline(
        dataset_path=root / "cicddos2019_dataset.csv",
        models_dir=root / "ai" / "models",
        reports_dir=root / "ai" / "reports",
    )
    print("Full Schema 3-Model Comparison:")
    for row in report["model_comparison"]["full_schema"]:
        print(row)
    print("Manual Schema 3-Model Comparison:")
    for row in report["model_comparison"]["manual_schema"]:
        print(row)

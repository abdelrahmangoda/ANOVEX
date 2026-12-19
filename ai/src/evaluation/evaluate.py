"""Pure-NumPy reproducible evaluation metrics for anomaly detection and classification."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


def _binary_roc_pr(
    y_true: np.ndarray, raw_scores: np.ndarray
) -> tuple[float, float, list[dict[str, float]], list[dict[str, float]]]:
    order = np.argsort(-raw_scores, kind="mergesort")
    y_sorted = y_true[order]
    total_pos = int((y_true == 1).sum())
    total_neg = int((y_true == 0).sum())
    if total_pos == 0 or total_neg == 0:
        return 0.0, 0.0, [], []

    tps = np.cumsum(y_sorted == 1)
    fps = np.cumsum(y_sorted == 0)

    tpr = tps / total_pos
    fpr = fps / total_neg
    precision = tps / (tps + fps)
    recall = tpr

    # Prepend (0, 0) for ROC
    fpr_full = np.concatenate(([0.0], fpr))
    tpr_full = np.concatenate(([0.0], tpr))
    roc_auc = float(np.trapezoid(tpr_full, fpr_full))

    # Average precision (stepwise PR-AUC)
    recall_prev = np.concatenate(([0.0], recall[:-1]))
    pr_auc = float(np.sum((recall - recall_prev) * precision))

    roc_idx = np.linspace(0, len(fpr_full) - 1, min(60, len(fpr_full)), dtype=int)
    roc_points = [
        {"fpr": round(float(fpr_full[i]), 4), "tpr": round(float(tpr_full[i]), 4)}
        for i in roc_idx
    ]
    pr_idx = np.linspace(0, len(precision) - 1, min(60, len(precision)), dtype=int)
    pr_points = [
        {"recall": round(float(recall[i]), 4), "precision": round(float(precision[i]), 4)}
        for i in pr_idx
    ]
    return roc_auc, pr_auc, roc_points, pr_points


def compute_binary_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    raw_scores: np.ndarray,
) -> dict[str, Any]:
    """Compute binary anomaly detection metrics (1 = Anomaly/Attack, 0 = Normal/Benign)."""
    tn = int(((y_true == 0) & (y_pred == 0)).sum())
    fp = int(((y_true == 0) & (y_pred == 1)).sum())
    fn = int(((y_true == 1) & (y_pred == 0)).sum())
    tp = int(((y_true == 1) & (y_pred == 1)).sum())

    total = tn + fp + fn + tp
    acc = (tp + tn) / total if total > 0 else 0.0
    prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
    fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0

    roc_auc, pr_auc, roc_points, pr_points = _binary_roc_pr(y_true, raw_scores)

    return {
        "accuracy": round(float(acc), 4),
        "precision": round(float(prec), 4),
        "recall": round(float(rec), 4),
        "f1_score": round(float(f1), 4),
        "false_positive_rate": round(float(fpr), 4),
        "roc_auc": round(float(roc_auc), 4),
        "pr_auc": round(float(pr_auc), 4),
        "confusion_matrix": {
            "tn": tn,
            "fp": fp,
            "fn": fn,
            "tp": tp,
            "matrix": [[tn, fp], [fn, tp]],
        },
        "roc_curve": roc_points,
        "pr_curve": pr_points,
        "support": {"benign": int((y_true == 0).sum()), "attack": int((y_true == 1).sum())},
    }


def compute_per_family_detection(
    labels: pd.Series,
    y_pred: np.ndarray,
) -> list[dict[str, Any]]:
    """Compute anomaly detection rate (recall) per ground-truth CIC-DDoS2019 Label."""
    results: list[dict[str, Any]] = []
    labels_arr = labels.astype(str).to_numpy()
    for label in sorted(np.unique(labels_arr)):
        mask = labels_arr == label
        total = int(mask.sum())
        flagged = int((y_pred[mask] == 1).sum())
        is_benign = label.lower() == "benign"
        rate = float(flagged / total) if total > 0 else 0.0
        results.append(
            {
                "label": label,
                "is_benign": is_benign,
                "total_samples": total,
                "flagged_as_anomaly": flagged,
                "detection_rate": round(rate, 4),
            }
        )
    return results


def compute_classifier_metrics(
    y_true_labels: np.ndarray,
    y_pred_labels: np.ndarray,
) -> dict[str, Any]:
    """Compute multi-class attack family classification metrics on attack flows."""
    classes = sorted(np.unique(y_true_labels))
    per_class: list[dict[str, Any]] = []
    f1s: list[float] = []
    supports: list[int] = []
    correct = int((y_true_labels == y_pred_labels).sum())
    acc = correct / len(y_true_labels) if len(y_true_labels) else 0.0

    for cls in classes:
        tp = int(((y_true_labels == cls) & (y_pred_labels == cls)).sum())
        fp = int(((y_true_labels != cls) & (y_pred_labels == cls)).sum())
        fn = int(((y_true_labels == cls) & (y_pred_labels != cls)).sum())
        sup = int((y_true_labels == cls).sum())
        p = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        r = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * p * r / (p + r)) if (p + r) > 0 else 0.0
        f1s.append(f1)
        supports.append(sup)
        per_class.append(
            {
                "attack_family": str(cls),
                "precision": round(p, 4),
                "recall": round(r, 4),
                "f1_score": round(f1, 4),
                "support": sup,
            }
        )

    macro_f1 = float(np.mean(f1s)) if f1s else 0.0
    total_sup = sum(supports)
    weighted_f1 = (
        float(sum(f * s for f, s in zip(f1s, supports)) / total_sup) if total_sup > 0 else 0.0
    )

    return {
        "accuracy": round(float(acc), 4),
        "macro_f1": round(macro_f1, 4),
        "weighted_f1": round(weighted_f1, 4),
        "per_class": sorted(per_class, key=lambda item: item["support"], reverse=True),
    }

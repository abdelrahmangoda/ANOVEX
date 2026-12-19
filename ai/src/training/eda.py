"""Exploratory Data Analysis (EDA) summary generator for CIC-DDoS2019."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from ai.src.data.loader import inspect_dataframe_quality, separate_features_and_targets
from ai.src.features.schema import MANUAL_FEATURE_NAMES


def generate_eda_report(df: pd.DataFrame) -> dict[str, Any]:
    """Compute reproducible EDA statistics from the raw CIC-DDoS2019 DataFrame."""
    quality = inspect_dataframe_quality(df)
    features, labels, classes = separate_features_and_targets(df)

    label_dist = (
        [{"label": str(k), "count": int(v)} for k, v in labels.value_counts().items()]
        if labels is not None
        else []
    )
    class_dist = (
        [{"class": str(k), "count": int(v)} for k, v in classes.value_counts().items()]
        if classes is not None
        else []
    )

    proto_dist: list[dict[str, Any]] = []
    if "Protocol" in features.columns:
        proto_map = {6: "TCP (6)", 17: "UDP (17)", 1: "ICMP (1)", 0: "HOPOPT (0)"}
        for proto_val, count in features["Protocol"].value_counts().head(10).items():
            p_int = int(proto_val) if pd.notna(proto_val) else -1
            proto_dist.append(
                {
                    "protocol": proto_map.get(p_int, f"Proto {p_int}"),
                    "code": p_int,
                    "count": int(count),
                }
            )

    # Compare Benign vs Attack medians/means on key manual features
    feature_comparison: list[dict[str, Any]] = []
    if classes is not None:
        is_benign = classes.str.lower() == "benign"
        clean_num = features.replace([np.inf, -np.inf], np.nan)
        for col in MANUAL_FEATURE_NAMES:
            if col not in clean_num.columns:
                continue
            b_vals = pd.to_numeric(clean_num.loc[is_benign, col], errors="coerce").dropna()
            a_vals = pd.to_numeric(clean_num.loc[~is_benign, col], errors="coerce").dropna()
            feature_comparison.append(
                {
                    "feature": col,
                    "benign_median": round(float(b_vals.median()), 4) if len(b_vals) else 0.0,
                    "benign_mean": round(float(b_vals.mean()), 4) if len(b_vals) else 0.0,
                    "attack_median": round(float(a_vals.median()), 4) if len(a_vals) else 0.0,
                    "attack_mean": round(float(a_vals.mean()), 4) if len(a_vals) else 0.0,
                }
            )

    return {
        "dataset_name": "CIC-DDoS2019",
        "dataset_doi": "10.17632/ssnc74xm6r.1",
        "quality": quality,
        "class_distribution": class_dist,
        "label_distribution": label_dist,
        "protocol_distribution": proto_dist,
        "feature_comparison": feature_comparison,
    }

"""Dataset loading and schema validation for CIC-DDoS2019 CSV files."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from ai.src.features.schema import COLUMN_ALIASES, INDEX_COLUMNS, TARGET_COLUMNS


class SchemaValidationError(ValueError):
    """Raised when an uploaded or training CSV fails schema validation."""


def normalize_columns(df: pd.DataFrame) -> pd.DataFrame:
    """Strip whitespace, drop unnamed index columns, and apply known CICFlowMeter aliases."""
    cleaned = df.copy()
    cleaned.columns = [str(col).strip() for col in cleaned.columns]
    drop_cols = [c for c in cleaned.columns if c in INDEX_COLUMNS or c.startswith("Unnamed:")]
    if drop_cols:
        cleaned = cleaned.drop(columns=drop_cols)
    rename_map = {c: COLUMN_ALIASES[c] for c in cleaned.columns if c in COLUMN_ALIASES}
    if rename_map:
        cleaned = cleaned.rename(columns=rename_map)
    return cleaned


def load_cicddos_csv(
    path: str | Path,
    *,
    nrows: int | None = None,
    require_targets: bool = True,
) -> pd.DataFrame:
    """Load a CIC-DDoS2019 CSV file with column normalization."""
    csv_path = Path(path)
    if not csv_path.exists():
        raise FileNotFoundError(f"Dataset file not found: {csv_path}")

    df = pd.read_csv(csv_path, nrows=nrows, low_memory=False)
    df = normalize_columns(df)

    if require_targets:
        missing_targets = [c for c in TARGET_COLUMNS if c not in df.columns]
        if missing_targets:
            raise SchemaValidationError(
                f"Dataset is missing required target columns: {missing_targets}"
            )
    return df


def separate_features_and_targets(
    df: pd.DataFrame,
) -> tuple[pd.DataFrame, pd.Series | None, pd.Series | None]:
    """Separate feature matrix X from Label and Class target columns (never leaking targets)."""
    normalized = normalize_columns(df)
    labels = normalized["Label"].astype(str).str.strip() if "Label" in normalized.columns else None
    classes = normalized["Class"].astype(str).str.strip() if "Class" in normalized.columns else None
    feature_df = normalized.drop(columns=[c for c in TARGET_COLUMNS if c in normalized.columns])
    return feature_df, labels, classes


def inspect_dataframe_quality(df: pd.DataFrame) -> dict[str, Any]:
    """Compute missing, infinite, and duplicate row counts without mutating the input."""
    numeric = df.select_dtypes(include=[np.number])
    inf_count = (
        int(np.isinf(numeric.to_numpy(dtype=float, copy=False)).sum()) if not numeric.empty else 0
    )
    nan_count = int(df.isna().sum().sum())
    dup_count = int(df.duplicated().sum())
    return {
        "rows": int(len(df)),
        "columns": int(len(df.columns)),
        "missing_values": nan_count,
        "infinite_values": inf_count,
        "duplicate_rows": dup_count,
    }

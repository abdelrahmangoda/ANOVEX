"""Shared pure-NumPy preprocessing pipeline for training, evaluation, and inference."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd
from ai.src.data.loader import SchemaValidationError, normalize_columns
from ai.src.features.schema import TARGET_COLUMNS


@dataclass
class FlowPreprocessor:
    """Deterministic, leak-free preprocessing pipeline for network flow features."""

    feature_names: list[str] = field(default_factory=list)
    dropped_zero_variance: list[str] = field(default_factory=list)
    medians: np.ndarray = field(default_factory=lambda: np.array([], dtype=float))
    iqrs: np.ndarray = field(default_factory=lambda: np.array([], dtype=float))
    benign_medians: dict[str, float] = field(default_factory=dict)
    benign_iqrs: dict[str, float] = field(default_factory=dict)
    benign_means: dict[str, float] = field(default_factory=dict)
    benign_stds: dict[str, float] = field(default_factory=dict)
    is_fitted: bool = False

    def _coerce_numeric(self, df: pd.DataFrame) -> pd.DataFrame:
        cleaned = normalize_columns(df)
        cleaned = cleaned.drop(columns=[c for c in TARGET_COLUMNS if c in cleaned.columns])
        for col in cleaned.columns:
            cleaned[col] = pd.to_numeric(cleaned[col], errors="coerce")
        return cleaned.replace([np.inf, -np.inf], np.nan)

    def fit(
        self, benign_df: pd.DataFrame, candidate_features: list[str] | None = None
    ) -> FlowPreprocessor:
        """Fit median imputer, RobustScaler, and benign reference stats on BENIGN flows only."""
        numeric_df = self._coerce_numeric(benign_df)
        if candidate_features is not None:
            missing = [f for f in candidate_features if f not in numeric_df.columns]
            if missing:
                raise SchemaValidationError(f"Training data missing expected features: {missing}")
            numeric_df = numeric_df[candidate_features]

        stds = numeric_df.std(numeric_only=True, skipna=True).fillna(0.0)
        self.dropped_zero_variance = [
            c for c in numeric_df.columns if stds[c] == 0.0 or numeric_df[c].isna().all()
        ]
        self.feature_names = [
            c for c in numeric_df.columns if c not in self.dropped_zero_variance
        ]
        if not self.feature_names:
            raise SchemaValidationError("No non-constant numeric features remain after preprocessing.")

        arr = numeric_df[self.feature_names].to_numpy(dtype=float, copy=True)
        meds = np.nanmedian(arr, axis=0)
        meds = np.where(np.isnan(meds), 0.0, meds)

        # Impute NaNs in place
        nan_mask = np.isnan(arr)
        if nan_mask.any():
            arr[nan_mask] = np.take(meds, np.where(nan_mask)[1])

        q25 = np.percentile(arr, 25, axis=0)
        q75 = np.percentile(arr, 75, axis=0)
        iqrs = q75 - q25
        col_stds = np.std(arr, axis=0)
        col_means = np.mean(arr, axis=0)

        safe_iqrs = np.where(iqrs > 1e-6, iqrs, np.where(col_stds > 1e-6, col_stds, 1.0))

        self.medians = meds
        self.iqrs = safe_iqrs
        for i, col in enumerate(self.feature_names):
            self.benign_medians[col] = float(meds[i])
            self.benign_iqrs[col] = float(safe_iqrs[i])
            self.benign_means[col] = float(col_means[i])
            self.benign_stds[col] = float(col_stds[i] if col_stds[i] > 1e-6 else 1.0)

        self.is_fitted = True
        return self

    def validate_columns(self, df: pd.DataFrame) -> tuple[bool, list[str]]:
        """Check whether a DataFrame contains all required model features."""
        normalized = normalize_columns(df)
        missing = [f for f in self.feature_names if f not in normalized.columns]
        return len(missing) == 0, missing

    def transform(self, df: pd.DataFrame) -> tuple[np.ndarray, pd.DataFrame]:
        """Transform input flows into Robust-scaled numpy array and cleaned unscaled DataFrame."""
        if not self.is_fitted:
            raise RuntimeError("FlowPreprocessor must be fitted before transform().")

        cleaned = self._coerce_numeric(df)
        missing = [f for f in self.feature_names if f not in cleaned.columns]
        if missing:
            raise SchemaValidationError(
                f"Input is missing {len(missing)} required feature(s): {missing[:8]}"
                + ("..." if len(missing) > 8 else "")
            )

        arr = cleaned[self.feature_names].to_numpy(dtype=float, copy=True)
        nan_mask = np.isnan(arr)
        if nan_mask.any():
            arr[nan_mask] = np.take(self.medians, np.where(nan_mask)[1])

        imputed_df = pd.DataFrame(arr, columns=self.feature_names, index=df.index)
        scaled_arr = (arr - self.medians) / self.iqrs
        # Clip extreme scaled values to [-1e4, 1e4] for numerical stability
        scaled_arr = np.clip(scaled_arr, -1e4, 1e4)
        return scaled_arr, imputed_df

    def metadata(self) -> dict[str, Any]:
        """Return JSON-serializable preprocessing metadata."""
        return {
            "feature_count": len(self.feature_names),
            "feature_names": list(self.feature_names),
            "dropped_zero_variance": list(self.dropped_zero_variance),
            "scaler": "RobustScaler(median/IQR)",
            "imputer": "MedianImputer",
        }

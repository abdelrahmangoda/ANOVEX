"""Pure-NumPy anomaly detection and stage-2 attack classification models."""

from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np


def _c_factor(n: int) -> float:
    """Average path length of unsuccessful search in a BST of n nodes (Liu et al. 2008)."""
    if n <= 1:
        return 0.0
    if n == 2:
        return 1.0
    h = math.log(n - 1) + 0.5772156649
    return 2.0 * h - (2.0 * (n - 1) / n)


@dataclass
class _IsoTree:
    features: np.ndarray
    thresholds: np.ndarray
    left: np.ndarray
    right: np.ndarray
    leaf_sizes: np.ndarray


class PureIsolationForest:
    """Vectorized Pure-NumPy Isolation Forest trained strictly on normal traffic."""

    def __init__(
        self,
        n_estimators: int = 120,
        max_samples: int = 256,
        random_state: int = 42,
    ) -> None:
        self.n_estimators = n_estimators
        self.max_samples = max_samples
        self.random_state = random_state
        self.trees: list[_IsoTree] = []
        self._sample_size: int = max_samples

    def fit(self, X: np.ndarray) -> PureIsolationForest:
        rng = np.random.default_rng(self.random_state)
        n_rows, n_cols = X.shape
        self._sample_size = min(self.max_samples, n_rows)
        max_depth = max(1, int(math.ceil(math.log2(max(self._sample_size, 2)))))
        self.trees = []

        for _ in range(self.n_estimators):
            idx = rng.choice(n_rows, size=self._sample_size, replace=False)
            sub = X[idx]
            features: list[int] = []
            thresholds: list[float] = []
            left: list[int] = []
            right: list[int] = []
            leaf_sizes: list[int] = []

            def build(node_indices: np.ndarray, depth: int) -> int:
                node_id = len(features)
                features.append(-1)
                thresholds.append(0.0)
                left.append(-1)
                right.append(-1)
                leaf_sizes.append(len(node_indices))

                if depth >= max_depth or len(node_indices) <= 1:
                    return node_id

                # Pick a random feature with non-zero range
                perm = rng.permutation(n_cols)
                chosen_col = -1
                cmin = 0.0
                cmax = 0.0
                for col in perm[: min(16, n_cols)]:
                    vals = sub[node_indices, col]
                    vmin = float(np.min(vals))
                    vmax = float(np.max(vals))
                    if vmax > vmin + 1e-12:
                        chosen_col = int(col)
                        cmin, cmax = vmin, vmax
                        break
                if chosen_col == -1:
                    return node_id

                split = float(rng.uniform(cmin, cmax))
                col_vals = sub[node_indices, chosen_col]
                left_mask = col_vals < split
                if not left_mask.any() or left_mask.all():
                    return node_id

                features[node_id] = chosen_col
                thresholds[node_id] = split
                left[node_id] = build(node_indices[left_mask], depth + 1)
                right[node_id] = build(node_indices[~left_mask], depth + 1)
                return node_id

            build(np.arange(self._sample_size), 0)
            self.trees.append(
                _IsoTree(
                    features=np.array(features, dtype=np.int32),
                    thresholds=np.array(thresholds, dtype=np.float64),
                    left=np.array(left, dtype=np.int32),
                    right=np.array(right, dtype=np.int32),
                    leaf_sizes=np.array(leaf_sizes, dtype=np.int32),
                )
            )
        return self

    def anomaly_scores(self, X: np.ndarray) -> np.ndarray:
        """Return raw Isolation Forest anomaly scores in (0, 1], higher = more anomalous."""
        n = len(X)
        c_n = max(_c_factor(self._sample_size), 1e-6)
        total_depths = np.zeros(n, dtype=np.float64)

        for tree in self.trees:
            nodes = np.zeros(n, dtype=np.int32)
            depths = np.zeros(n, dtype=np.float64)
            active = np.ones(n, dtype=bool)

            while active.any():
                act_idx = np.where(active)[0]
                act_nodes = nodes[act_idx]
                feats = tree.features[act_nodes]
                is_leaf = feats == -1
                if is_leaf.any():
                    leaf_rows = act_idx[is_leaf]
                    sizes = tree.leaf_sizes[act_nodes[is_leaf]]
                    adj = np.array([_c_factor(int(s)) for s in sizes], dtype=np.float64)
                    depths[leaf_rows] += adj
                    active[leaf_rows] = False

                internal = ~is_leaf
                if internal.any():
                    int_rows = act_idx[internal]
                    int_nodes = act_nodes[internal]
                    int_feats = feats[internal]
                    go_left = X[int_rows, int_feats] < tree.thresholds[int_nodes]
                    nodes[int_rows] = np.where(
                        go_left, tree.left[int_nodes], tree.right[int_nodes]
                    )
                    depths[int_rows] += 1.0

            total_depths += depths

        mean_depths = total_depths / max(len(self.trees), 1)
        return np.power(2.0, -mean_depths / c_n)


class PCAReconstructionDetector:
    """Linear Autoencoder / PCA reconstruction-error anomaly detector trained on normal data."""

    def __init__(self, explained_variance_ratio: float = 0.95) -> None:
        self.explained_variance_ratio = explained_variance_ratio
        self.mean_: np.ndarray = np.array([])
        self.components_: np.ndarray = np.array([])

    def fit(self, X: np.ndarray) -> PCAReconstructionDetector:
        # Subsample if very large for fast SVD
        sub = X[:50_000] if len(X) > 50_000 else X
        self.mean_ = np.mean(sub, axis=0)
        centered = np.clip(sub - self.mean_, -1e3, 1e3)
        _, s, vt = np.linalg.svd(centered, full_matrices=False)
        var = s**2
        total_var = float(np.sum(var))
        if total_var <= 1e-12:
            self.components_ = vt[:1]
            return self
        cum = np.cumsum(var) / total_var
        k = int(np.searchsorted(cum, self.explained_variance_ratio) + 1)
        k = max(1, min(k, vt.shape[0] - 1 if vt.shape[0] > 1 else 1))
        self.components_ = vt[:k]
        return self

    def anomaly_scores(self, X: np.ndarray) -> np.ndarray:
        centered = np.clip(X - self.mean_, -1e3, 1e3)
        proj = (centered @ self.components_.T) @ self.components_
        err = np.sqrt(np.mean((centered - proj) ** 2, axis=1))
        return np.log1p(err)


class MahalanobisDetector:
    """Regularized Gaussian Mahalanobis distance detector trained on normal data."""

    def __init__(self, shrinkage: float = 1e-2) -> None:
        self.shrinkage = shrinkage
        self.mean_: np.ndarray = np.array([])
        self.precision_: np.ndarray = np.array([])

    def fit(self, X: np.ndarray) -> MahalanobisDetector:
        sub = X[:50_000] if len(X) > 50_000 else X
        self.mean_ = np.mean(sub, axis=0)
        centered = np.clip(sub - self.mean_, -1e3, 1e3)
        cov = np.cov(centered, rowvar=False)
        if cov.ndim == 0:
            cov = np.array([[float(cov)]])
        reg_cov = cov + self.shrinkage * np.eye(cov.shape[0])
        self.precision_ = np.linalg.pinv(reg_cov)
        return self

    def anomaly_scores(self, X: np.ndarray) -> np.ndarray:
        centered = np.clip(X - self.mean_, -1e3, 1e3)
        left = centered @ self.precision_
        d2 = np.maximum(np.sum(left * centered, axis=1), 0.0)
        return np.log1p(np.sqrt(d2))


@dataclass
class PrototypeAttackClassifier:
    """Stage-2 supervised nearest-centroid classifier with temperature-scaled softmax."""

    classes_: np.ndarray = field(default_factory=lambda: np.array([], dtype=str))
    centroids_: np.ndarray = field(default_factory=lambda: np.array([], dtype=float))
    temperature: float = 1.5

    def fit(self, X: np.ndarray, y: np.ndarray) -> PrototypeAttackClassifier:
        unique_classes = np.unique(y)
        self.classes_ = unique_classes.astype(str)
        centroids = []
        for cls in unique_classes:
            cls_rows = X[y == cls]
            # Use median prototype for robustness against heavy-tailed flow outliers
            centroids.append(np.median(cls_rows, axis=0))
        self.centroids_ = np.vstack(centroids)
        return self

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        # L2 distance to each attack-family prototype in log1p-compressed space
        x_comp = np.sign(X) * np.log1p(np.abs(X))
        c_comp = np.sign(self.centroids_) * np.log1p(np.abs(self.centroids_))
        dists = np.sqrt(
            np.maximum(
                np.sum((x_comp[:, None, :] - c_comp[None, :, :]) ** 2, axis=2),
                0.0,
            )
        )
        logits = -dists / max(self.temperature, 1e-3)
        logits -= np.max(logits, axis=1, keepdims=True)
        exp_l = np.exp(logits)
        return exp_l / np.sum(exp_l, axis=1, keepdims=True)

    def predict(self, X: np.ndarray) -> np.ndarray:
        probs = self.predict_proba(X)
        return self.classes_[np.argmax(probs, axis=1)]

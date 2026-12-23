"""Entraînement, réglage de la fourchette et mesure de l'erreur."""
from typing import NamedTuple

import lightgbm as lgb
import numpy as np
import pandas as pd

COVERAGE = 0.80
PARAMS = {
    "learning_rate": 0.05, "num_leaves": 63, "min_data_in_leaf": 60, "feature_fraction": 0.7,
    "bagging_fraction": 0.8, "bagging_freq": 1, "lambda_l2": 5.0, "max_bin": 255,
    "seed": 7, "deterministic": True, "force_row_wise": True, "verbosity": -1,
}
TREES = 500


class Split(NamedTuple):
    fit: pd.DataFrame
    calib: pd.DataFrame
    test: pd.DataFrame


class Trio(NamedTuple):
    mid: lgb.Booster
    low: lgb.Booster
    high: lgb.Booster


def split(sales: pd.DataFrame) -> Split:
    """Dernier semestre civil pour le test, le précédent pour la fourchette, le reste pour l'apprentissage."""
    semester = sales.month // 6  # le mois 0 est juillet 2021
    last = semester.max()
    return Split(sales[semester < last - 1], sales[semester == last - 1], sales[semester == last])


def train(X: pd.DataFrame, ppm2, trees: int = TREES, params: dict | None = None) -> Trio:
    target = np.log(np.asarray(ppm2, float))

    def fit(rounds, **objective):
        return lgb.train({**PARAMS, **(params or {}), **objective}, lgb.Dataset(X, target), rounds)

    side = {"objective": "quantile", "num_leaves": 31}
    return Trio(
        fit(trees, objective="regression_l1"),
        fit(max(1, trees // 2), **side, alpha=(1 - COVERAGE) / 2),
        fit(max(1, trees // 2), **side, alpha=(1 + COVERAGE) / 2),
    )


def calibrate(trio: Trio, X: pd.DataFrame, ppm2) -> float:
    """Marge conforme : ce qu'il faut ajouter de chaque côté pour contenir 80 % de ventes jamais vues."""
    actual = np.log(np.asarray(ppm2, float))
    miss = np.maximum(trio.low.predict(X) - actual, actual - trio.high.predict(X))
    level = min(1.0, np.ceil((len(miss) + 1) * COVERAGE) / len(miss))
    return float(np.quantile(miss, level, method="higher"))


def predict(trio: Trio, margin: float, X: pd.DataFrame) -> pd.DataFrame:
    mid = trio.mid.predict(X)
    low = np.minimum(trio.low.predict(X) - margin, mid)
    high = np.maximum(trio.high.predict(X) + margin, mid)
    return pd.DataFrame({"ppm2": np.exp(mid), "low": np.exp(low), "high": np.exp(high)}, index=X.index)


def _ape(estimate, actual) -> np.ndarray:
    actual = np.asarray(actual, float)
    return np.abs(np.asarray(estimate, float) - actual) / actual


def median_ape(estimate, actual) -> float:
    return float(np.nanmedian(_ape(estimate, actual)))


def evaluate(predicted: pd.DataFrame, actual, baseline) -> dict:
    actual, error = np.asarray(actual, float), _ape(predicted.ppm2, actual)
    covered = (predicted.low.to_numpy() <= actual) & (actual <= predicted.high.to_numpy())
    return {
        "median_ape": round(float(np.median(error)), 4),
        "within10": round(float((error <= 0.10).mean()), 4),
        "within20": round(float((error <= 0.20).mean()), 4),
        "coverage": round(float(covered.mean()), 4),
        "baseline_median_ape": round(median_ape(baseline, actual), 4),
        "n_test": len(actual),
    }

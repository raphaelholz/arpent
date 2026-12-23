import numpy as np
import pandas as pd
import pytest

from arpent.model import calibrate, evaluate, median_ape, predict, split, train


@pytest.fixture(scope="module")
def synthetic():
    rng = np.random.default_rng(0)
    n = 9000
    X = pd.DataFrame({"a": rng.uniform(0, 1, n), "b": rng.uniform(0, 1, n)})
    X.loc[::17, "b"] = np.nan
    ppm2 = np.exp(9 + 0.5 * X.a + rng.normal(0, 0.05 + 0.2 * X.a, n)).to_numpy()
    return X, ppm2


@pytest.fixture(scope="module")
def fitted(synthetic):
    X, ppm2 = synthetic
    trio = train(X[:4000], ppm2[:4000], trees=80)
    return trio, calibrate(trio, X[4000:6500], ppm2[4000:6500])


def test_split_is_chronological_by_civil_semester():
    sales = pd.DataFrame({"month": list(range(60)) * 3})
    parts = split(sales)
    assert set(parts.test.month) == set(range(54, 60))  # janvier à juin 2026
    assert set(parts.calib.month) == set(range(48, 54))
    assert set(parts.fit.month) == set(range(0, 48))


def test_range_is_ordered(synthetic, fitted):
    out = predict(*fitted, synthetic[0][6500:])
    assert ((out.low <= out.ppm2) & (out.ppm2 <= out.high)).all()


def test_range_covers_80_percent_of_unseen_sales(synthetic, fitted):
    X, ppm2 = synthetic
    out = predict(*fitted, X[6500:])
    covered = ((out.low <= ppm2[6500:]) & (ppm2[6500:] <= out.high)).mean()
    assert 0.77 <= covered <= 0.83


def test_training_is_deterministic(synthetic):
    X, ppm2 = synthetic
    first, second = (train(X[:2000], ppm2[:2000], trees=20) for _ in range(2))
    np.testing.assert_array_equal(first.mid.predict(X), second.mid.predict(X))


def test_median_ape():
    assert median_ape([90, 110, 100], [100, 100, 100]) == pytest.approx(0.10)


def test_evaluate():
    out = pd.DataFrame({"ppm2": [95.0, 115, 130, 100], "low": [90.0, 105, 120, 90], "high": [110.0, 130, 140, 110]})
    got = evaluate(out, actual=[100.0] * 4, baseline=[80.0, 80, 80, np.nan])
    assert got == {"median_ape": 0.1, "within10": 0.5, "within20": 0.75, "coverage": 0.5,
                   "baseline_median_ape": 0.2, "n_test": 4}

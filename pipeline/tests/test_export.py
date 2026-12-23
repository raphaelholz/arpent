import re

import numpy as np
import pandas as pd
import pytest

from arpent.export import compact_model, quartier_stats, sales_columns, walk
from arpent.model import train


def sales(n, month, ppm2=10000.0, quartier="7510401"):
    return pd.DataFrame({
        "date": pd.Timestamp("2026-06-30"), "month": month, "price": ppm2 * 40, "surface": 40.0, "rooms": 2, "ppm2": ppm2,
        "parcel_id": "75104000AB0001", "street": "Rue de Rivoli", "lon": 2.3604, "lat": 48.8556, "quartier": quartier,
    }, index=range(n))


def test_sales_file_has_only_public_fields():
    columns = sales_columns(sales(3, 59))
    assert set(columns) == {"lon", "lat", "month", "surface", "rooms", "price", "street", "streets"}
    assert "75104000AB0001" not in str(columns) and "2026-06-30" not in str(columns)
    assert not any(re.match(r"\d", s) for s in columns["streets"])
    assert columns["streets"][columns["street"][0]] == "Rue de Rivoli"


def test_exported_trees_match_lightgbm_with_missing_values():
    rng = np.random.default_rng(1)
    X = pd.DataFrame(rng.normal(size=(3000, 3)), columns=list("abc"))
    X = X.mask(rng.uniform(size=X.shape) < 0.15)
    X["d"] = np.where(rng.uniform(size=3000) < 0.5, 0.0, 5.0)  # jamais manquante à l'apprentissage
    y = np.exp(9 + 0.3 * X.a.fillna(1) + 0.2 * X.b.fillna(-1) + 0.1 * X.d)
    booster = train(X, y, trees=30).mid
    probe = X.copy()
    probe.loc[::5, "d"] = np.nan
    np.testing.assert_allclose(walk(compact_model(booster), probe.to_numpy()), booster.predict(probe), rtol=1e-6)


def test_quartier_stats():
    recent, before = sales(10, 50, 10500.0), sales(10, 40, 10000.0)
    few = sales(9, 50, quartier="7510402")
    stats = quartier_stats(pd.concat([recent, before, few]), last_month=59)
    assert stats["7510401"] == {"ppm2": 10500, "n": 10, "change1y": pytest.approx(0.05)}
    assert stats["7510402"] == {"ppm2": None, "n": 9, "change1y": None}

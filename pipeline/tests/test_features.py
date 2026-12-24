import math

import numpy as np
import pandas as pd
import pytest

from arpent.features import GROUPS, build_features, price_index

HERE = (2.3600, 48.8550)


def sales(n, month, ppm2=10000.0, lon=HERE[0], lat=HERE[1], quartier="7510401", **over):
    base = dict(month=month, ppm2=float(ppm2), lon=lon, lat=lat, quartier=quartier, arr=4, surface=40.0, rooms=2,
                station_m=100.0, stations_500m=2, year=1900.0, dpe=4.0, height=18.0, levels=6.0, floor=3.0)
    return pd.DataFrame([{**base, **over}] * n)


def background(prices: dict[int, float]):
    """Ventes d'un autre quartier, très loin, qui fixent seulement l'indice."""
    return pd.concat([sales(200, m, p, lon=2.2600, lat=48.8800, quartier="7511601") for m, p in prices.items()])


FLAT = background({m: 10000 for m in range(0, 50)})


def features(target, *history):
    return build_features(target, pd.concat([FLAT, *history], ignore_index=True)).iloc[0]


def test_index_uses_three_previous_months_only():
    index = price_index(background({0: 9000, 1: 10000, 2: 11000, 3: 30000}))
    assert math.isnan(index[0])
    assert index[3] == 10000


def test_future_and_same_month_never_used():
    past, now, later = sales(25, 30, 9000), sales(25, 40, 39000), sales(25, 41, 39000)
    alone, all_known = features(sales(1, 40), past), features(sales(1, 40), past, now, later)
    pd.testing.assert_series_equal(alone, all_known)
    assert alone.near_ppm2 == 9000


def test_24_months_old_is_kept_and_older_ignored():
    assert features(sales(1, 40), sales(20, 16, 9000)).near_ppm2 == 9000
    far = features(sales(1, 40), sales(20, 15, 9000))
    assert far.near_ppm2 == 10000 and far.near_dist > 5000


def test_fewer_than_20_neighbours_is_nan():
    target = sales(1, 40)
    out = build_features(target, sales(19, 30)).iloc[0]
    assert math.isnan(out.near_ppm2) and math.isnan(out.near_dist)


def test_fewer_than_10_in_quartier_is_nan():
    assert math.isnan(features(sales(1, 40), sales(9, 30)).quartier_ppm2)
    assert features(sales(1, 40), sales(10, 30)).quartier_ppm2 == 10000


def test_neighbours_are_indexed_to_target_month():
    prices = {m: (10000 if m < 35 else 11000) for m in range(20, 40)}
    local = sales(20, 30, 10000)
    out = build_features(sales(1, 40), pd.concat([background(prices), local], ignore_index=True)).iloc[0]
    assert out.near_ppm2 == pytest.approx(11000)
    assert out.quartier_ppm2 == pytest.approx(11000)


def test_ties_prefer_recent_then_cheaper():
    old, recent, dear = sales(20, 20, 5000), sales(10, 30, 8000), sales(20, 30, 12000)
    # À distance égale : les 10 ventes à 8000 du mois 30, puis 10 à 12000 du même mois.
    assert features(sales(1, 40), old, recent, dear).near_ppm2 == 10000


def test_near_dist_is_distance_of_20th():
    out = features(sales(1, 40), sales(19, 30), sales(1, 30, lat=HERE[1] + 0.0030))
    assert out.near_dist == pytest.approx(333.6, abs=0.1)


def test_surface_per_room_and_column_order():
    out = build_features(sales(1, 40, surface=45.0, rooms=3), FLAT)
    assert out.surface_per_room.iloc[0] == 15
    assert list(out) == sum(GROUPS.values(), [])


def test_groups():
    assert list(GROUPS) == ["emplacement", "taille", "immeuble", "etage", "periode"]

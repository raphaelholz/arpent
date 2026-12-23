import io
import json
import urllib.error

import numpy as np
import pandas as pd
import pytest

from arpent.clean import round_position
from arpent import run
from arpent.run import GateFailure, build_site, check_gates, is_new, previous_meta, publish
from arpent.sources import DvfRelease


def meta(n=1000, err=0.10, baseline=0.13):
    return {"nSales": n, "metrics": {"median_ape": err, "baseline_median_ape": baseline}}


def test_first_run_has_no_previous():
    assert check_gates(meta(), None) == []


def test_gate_sales_drop_over_20_percent():
    assert check_gates(meta(n=799), meta(n=1000))
    assert check_gates(meta(n=800), meta(n=1000)) == []


def test_gate_error_rise_over_2_points():
    assert check_gates(meta(err=0.1201), meta(err=0.10))
    assert check_gates(meta(err=0.12), meta(err=0.10)) == []


@pytest.mark.parametrize("err", [0.13, 0.14])
def test_gate_model_must_beat_baseline(err):
    assert check_gates(meta(err=err, baseline=0.13), None)


def test_release_already_online_is_not_new():
    release = DvfRelease("https://x/20261021/dvf.csv.gz", "2026-10-21", 1)
    assert is_new(release, None)
    assert is_new(release, {"release": "https://x/20260420/dvf.csv.gz"})
    assert not is_new(release, {"release": release.url})


def _answer(monkeypatch, result):
    def urlopen(url, timeout):
        if isinstance(result, Exception):
            raise result
        return io.BytesIO(result)
    monkeypatch.setattr(run.urllib.request, "urlopen", urlopen)


def test_missing_site_means_first_publication(monkeypatch):
    _answer(monkeypatch, urllib.error.HTTPError("u", 404, "absent", {}, None))
    assert previous_meta("https://site/data/meta.json") is None
    assert previous_meta(None) is None


def test_site_in_trouble_is_not_a_first_publication(monkeypatch):
    # Sinon les garde-fous seraient sautés au moment où l'on en a besoin.
    _answer(monkeypatch, urllib.error.HTTPError("u", 503, "panne", {}, None))
    with pytest.raises(urllib.error.HTTPError):
        previous_meta("https://site/data/meta.json")
    _answer(monkeypatch, b"<!doctype html>")
    with pytest.raises(ValueError):
        previous_meta("https://site/data/meta.json")


def test_failed_gate_leaves_published_files_untouched(tmp_path):
    out = tmp_path / "data"
    out.mkdir()
    (out / "meta.json").write_text("ancien")
    with pytest.raises(GateFailure):
        publish({"meta.json": meta(err=0.5)}, out, previous=None)
    assert [p.name for p in out.iterdir()] == ["meta.json"]
    assert (out / "meta.json").read_text() == "ancien"


def test_publish_replaces_everything(tmp_path):
    out = tmp_path / "data"
    out.mkdir()
    (out / "perime.json").write_text("x")
    publish({"meta.json": meta(), "buildings/7510401.json": []}, out, previous=None)
    assert sorted(p.relative_to(out).as_posix() for p in out.rglob("*.json")) == ["buildings/7510401.json", "meta.json"]


@pytest.fixture(scope="module")
def site():
    """Un petit marché inventé, mené jusqu'aux fichiers du site."""
    rng = np.random.default_rng(3)
    n = 6000
    lon, lat = round_position(rng.uniform(2.352, 2.366, n), rng.uniform(48.852, 48.860, n))
    surface = rng.uniform(15, 120, n).round()
    month = rng.integers(0, 60, n)
    ppm2 = 10000 * np.exp(rng.normal(0, 0.1, n)) * (1 + (lon - 2.359) * 20)
    raw = pd.DataFrame({
        "date": pd.Timestamp("2021-07-01") + pd.to_timedelta(month * 30, unit="D"), "month": month, "price": ppm2 * surface,
        "surface": surface, "rooms": np.maximum(1, surface // 25).astype(int), "ppm2": ppm2, "parcel_id": "P1",
        "street": "Rue de Rivoli", "lon": lon, "lat": lat,
    })
    buildings = pd.DataFrame({
        "building_id": ["b1"], "parcel_ids": ["P1"], "lon": [2.36041], "lat": [48.8555], "year": [1900.0], "dpe": [np.nan],
        "height": [18.0], "levels": [6.0], "dwellings": [10],
    })
    return build_site(raw, buildings, DvfRelease("https://x/20261021/dvf.csv.gz", "2026-10-21", 1), "2026-12-23", trees=20)


def test_site_files(site):
    assert {"meta.json", "quartiers.geojson", "sales.json", "model.json", "stations.json", "parity.json",
            "buildings/7510402.json"} <= set(site)
    json.dumps(site, allow_nan=False)


def test_meta(site):
    meta = site["meta.json"]
    assert meta["lastMonth"] == 59 and meta["nSales"] == 6000 and meta["release"] == "https://x/20261021/dvf.csv.gz"
    assert meta["features"] == sum(meta["groups"].values(), [])
    assert set(meta["reference"]) == set(meta["features"])
    assert (meta["metrics"]["test_from"], meta["metrics"]["test_to"]) == ("2026-01", "2026-06")
    assert meta["index"][0] is None


def test_parity_cases_are_estimated_at_last_month(site):
    cases = site["parity.json"]
    assert len(cases) == 200
    assert set(cases[0]) == {"input", "ppm2", "low", "high"}
    assert all(c["low"] <= c["ppm2"] <= c["high"] for c in cases)


def test_unknown_building_values_are_null(site):
    assert site["buildings/7510402.json"] == [[2.36041, 48.8555, 1900, None, 18, 6]]

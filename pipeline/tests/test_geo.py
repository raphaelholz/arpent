import pandas as pd
import pytest

from arpent.geo import add_quartier, add_stations, paris_stations


def at(lon, lat):
    return pd.DataFrame({"lon": [lon], "lat": [lat]})


def stations(*rows):
    return pd.DataFrame(rows, columns=["name", "lon", "lat"])


def test_rivoli_is_in_4th():
    out = add_quartier(at(2.36041, 48.8555))
    assert out.arr.iloc[0] == 4
    assert out.quartier.iloc[0].startswith("75104")


def test_outside_paris_removed():
    assert add_quartier(at(2.2137, 48.9010)).empty


def test_station_distance_in_metres():
    out = add_stations(at(2.35, 48.850), stations(("A", 2.35, 48.851)))
    assert out.station_m.iloc[0] == pytest.approx(111, abs=1)


def test_stations_within_500m_are_counted():
    near, near2, far = ("A", 2.35, 48.851), ("B", 2.35, 48.853), ("C", 2.35, 48.856)
    assert add_stations(at(2.35, 48.850), stations(near, near2, far)).stations_500m.iloc[0] == 2


def raw(name, zone, mode, lon=2.35, lat=48.85):
    return {"nom_zdc": name, "id_ref_zdc": zone, "mode": mode, "geo_point_2d": {"lon": lon, "lat": lat}}


def test_same_station_counted_once():
    assert len(paris_stations([raw("Nation", 1, "METRO"), raw("Nation", 1, "RER"), raw("Nation", 1, "METRO")])) == 1


def test_mainline_and_distant_stations_ignored():
    assert paris_stations([raw("Gare", 1, "TRAIN"), raw("Égly", 2, "RER", 2.22, 48.58)]).empty

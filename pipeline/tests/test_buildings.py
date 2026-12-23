import io
import zipfile

import pandas as pd
import pytest

from arpent.buildings import add_building, read_archive


def buildings(*rows):
    return pd.DataFrame(rows, columns=["building_id", "parcel_ids", "lon", "lat", "year", "dpe", "height", "levels", "dwellings"])


SALE = pd.DataFrame({"parcel_id": ["P1"], "surface": [40.0]})
SMALL = ("b1", "P1", 2.35, 48.85, 1990.0, 3.0, 9.0, 3.0, 2)
LARGE = ("b2", "P0 P1", 2.35, 48.85, 1900.0, 5.0, 20.0, 6.0, 30)


def test_parcel_with_two_buildings_takes_most_dwellings():
    out = add_building(SALE, buildings(SMALL, LARGE))
    assert len(out) == 1
    assert (out.year.iloc[0], out.dpe.iloc[0], out.levels.iloc[0]) == (1900, 5, 6)


def test_unknown_parcel_is_nan():
    out = add_building(SALE.assign(parcel_id="P9"), buildings(SMALL))
    assert out[["year", "dpe", "height", "levels"]].isna().all(axis=None)

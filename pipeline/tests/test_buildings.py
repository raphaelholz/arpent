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


def table(name, header, *rows):
    return f"csv/{name}.csv", ";".join(header) + "\n" + "".join(";".join(map(str, r)) + "\n" for r in rows)


def test_read_archive_joins_tables_by_building(tmp_path):
    shape = "MULTIPOLYGON (((652000 6862000,652020 6862000,652020 6862020,652000 6862020,652000 6862000)))"
    tables = [
        table("batiment_groupe", ["geom_groupe", "batiment_groupe_id"], [f'"{shape}"', "b1"], [f'"{shape}"', "sans-logement"]),
        table("batiment_groupe_ffo_bat", ["batiment_groupe_id", "nb_niveau", "annee_construction", "nb_log"],
              ["b1", 6, 1900, 30], ["sans-logement", 1, 1950, 0]),
        table("batiment_groupe_bdtopo_bat", ["batiment_groupe_id", "hauteur_mean"], ["b1", 20]),
        table("batiment_groupe_dpe_representatif_logement", ["batiment_groupe_id", "classe_bilan_dpe"], ["b1", "E"]),
        table("rel_batiment_groupe_parcelle", ["batiment_groupe_id", "parcelle_id"], ["b1", "P2"], ["b1", "P1"]),
    ]
    path = tmp_path / "bdnb.zip"
    with zipfile.ZipFile(path, "w") as archive:
        for name, text in tables:
            archive.writestr(name, text)
    out = read_archive(path)
    assert len(out) == 1
    row = out.iloc[0]
    assert (row.parcel_ids, row.year, row.dpe, row.height, row.levels, row.dwellings) == ("P1 P2", 1900, 5, 20, 6, 30)
    assert row.lon == pytest.approx(2.346, abs=0.01) and row.lat == pytest.approx(48.857, abs=0.01)

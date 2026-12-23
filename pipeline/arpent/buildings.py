"""Immeubles de la BDNB : année, DPE, hauteur et niveaux, reliés aux ventes par la parcelle."""
import zipfile
from functools import lru_cache
from pathlib import Path

import pandas as pd
import shapely
from pyproj import Transformer

from .geo import REFERENCE

ARCHIVE_URL = ("https://open-data.s3.fr-par.scw.cloud/bdnb_millesime_2026-02-b/millesime_2026-02-b_dep75/"
               "open_data_millesime_2026-02-b_dep75_csv.zip")
KEY = "batiment_groupe_id"
VALUES = ["year", "dpe", "height", "levels"]
_wgs84 = Transformer.from_crs(2154, 4326, always_xy=True)


def read_archive(path: Path) -> pd.DataFrame:
    """Un immeuble par ligne, seulement ceux qui ont au moins un logement."""
    with zipfile.ZipFile(path) as archive:
        def table(name, *columns):
            with archive.open(f"csv/{name}.csv") as file:
                return pd.read_csv(file, sep=";", usecols=[KEY, *columns], low_memory=False)

        usage = table("batiment_groupe_ffo_bat", "nb_niveau", "annee_construction", "nb_log")
        usage = usage[usage.nb_log > 0]
        shapes = table("batiment_groupe", "geom_groupe")
        heights = table("batiment_groupe_bdtopo_bat", "hauteur_mean")
        energy = table("batiment_groupe_dpe_representatif_logement", "classe_bilan_dpe")
        links = table("rel_batiment_groupe_parcelle", "parcelle_id")

    parcels = links.sort_values("parcelle_id").groupby(KEY).parcelle_id.agg(lambda ids: " ".join(dict.fromkeys(ids)))
    df = usage.merge(shapes, on=KEY).merge(heights, on=KEY, how="left").merge(energy, on=KEY, how="left")
    df = df.merge(parcels.rename("parcel_ids"), left_on=KEY, right_index=True)
    centres = shapely.point_on_surface(shapely.from_wkt(df.geom_groupe))
    lon, lat = _wgs84.transform(shapely.get_x(centres), shapely.get_y(centres))
    return pd.DataFrame({
        "building_id": df[KEY], "parcel_ids": df.parcel_ids, "lon": lon.round(5), "lat": lat.round(5),
        "year": df.annee_construction, "dpe": df.classe_bilan_dpe.map({c: i for i, c in enumerate("ABCDEFG", 1)}),
        "height": df.hauteur_mean, "levels": df.nb_niveau, "dwellings": df.nb_log.astype(int),
    }).sort_values("building_id").reset_index(drop=True)


@lru_cache
def reference_buildings() -> pd.DataFrame:
    return pd.read_csv(REFERENCE / "buildings.csv.gz")


def add_building(df: pd.DataFrame, buildings: pd.DataFrame | None = None) -> pd.DataFrame:
    buildings = reference_buildings() if buildings is None else buildings
    # Une parcelle peut porter plusieurs immeubles : on garde celui qui a le plus de logements.
    by_parcel = (buildings.assign(parcel_id=buildings.parcel_ids.str.split()).explode("parcel_id")
                 .sort_values(["dwellings", "building_id"], ascending=[False, True])
                 .drop_duplicates("parcel_id").set_index("parcel_id"))
    found = by_parcel.reindex(df.parcel_id)
    return df.assign(**{c: found[c].to_numpy(float) for c in VALUES})

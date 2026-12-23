"""Quartiers administratifs et stations de métro, RER et tram."""
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd
import shapely
from scipy.spatial import cKDTree

REFERENCE = Path(__file__).parent.parent / "reference"
MODES = {"METRO", "RER", "TRAMWAY"}
# Paris et une marge d'environ 1 km, pour les stations juste derrière le périphérique.
BOX = (2.21, 48.805, 2.48, 48.912)


def to_metres(lon, lat) -> np.ndarray:
    """Projection plane, précise à mieux que 1 % dans Paris et identique dans le navigateur."""
    return np.column_stack([np.asarray(lon, float) * 73_000, np.asarray(lat, float) * 111_200])


@lru_cache
def quartiers() -> dict:
    return json.loads((REFERENCE / "quartiers.geojson").read_text(encoding="utf-8"))


def add_quartier(df: pd.DataFrame) -> pd.DataFrame:
    features = quartiers()["features"]
    tree = shapely.STRtree([shapely.geometry.shape(f["geometry"]) for f in features])
    row, zone = tree.query(shapely.points(df.lon, df.lat), predicate="intersects")
    # Un point posé exactement sur une limite reçoit un seul quartier.
    found = pd.Series(zone, index=row).groupby(level=0).min()
    out = df.iloc[found.index].copy()
    out["quartier"] = [features[z]["properties"]["code"] for z in found]
    out["arr"] = [features[z]["properties"]["arr"] for z in found]
    return out.reset_index(drop=True)


def paris_stations(records: list[dict]) -> pd.DataFrame:
    rows = [
        (r["id_ref_zdc"], r["nom_zdc"], r["geo_point_2d"]["lon"], r["geo_point_2d"]["lat"])
        for r in records if r["mode"] in MODES
    ]
    df = pd.DataFrame(rows, columns=["zone", "name", "lon", "lat"])
    df = df[df.lon.between(BOX[0], BOX[2]) & df.lat.between(BOX[1], BOX[3])]
    out = df.groupby("zone").agg(name=("name", "first"), lon=("lon", "mean"), lat=("lat", "mean"))
    return out.round(5).sort_values("name").reset_index(drop=True)


@lru_cache
def reference_stations() -> pd.DataFrame:
    return pd.read_csv(REFERENCE / "stations.csv")


def add_stations(df: pd.DataFrame, stations: pd.DataFrame | None = None) -> pd.DataFrame:
    stations = reference_stations() if stations is None else stations
    tree, points = cKDTree(to_metres(stations.lon, stations.lat)), to_metres(df.lon, df.lat)
    return df.assign(station_m=tree.query(points)[0],
                     stations_500m=tree.query_ball_point(points, 500, return_length=True))


def write_references(quartier_file: Path, station_file: Path) -> None:
    """Réduit les fichiers officiels à ce que le projet utilise."""
    source = json.loads(quartier_file.read_text(encoding="utf-8"))
    features = [{
        "type": "Feature",
        "properties": {"code": f["properties"]["c_quinsee"], "name": f["properties"]["l_qu"], "arr": f["properties"]["c_ar"]},
        "geometry": json.loads(shapely.to_geojson(shapely.set_precision(shapely.geometry.shape(f["geometry"]), 1e-6))),
    } for f in sorted(source["features"], key=lambda f: f["properties"]["c_quinsee"])]
    collection = {"type": "FeatureCollection", "features": features}
    (REFERENCE / "quartiers.geojson").write_text(json.dumps(collection, ensure_ascii=False), encoding="utf-8")
    records = json.loads(station_file.read_text(encoding="utf-8"))
    paris_stations(records).to_csv(REFERENCE / "stations.csv", index=False, lineterminator="\n")

"""Ventes inventées, pour essayer ou tester le site sans télécharger ni publier de vraies ventes."""
import argparse
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from .buildings import reference_buildings
from .clean import COLUMNS, round_position
from .run import build_site, publish
from .sources import DvfRelease

RELEASE = DvfRelease("invente", "", 0)
CENTRE = 2.335, 48.862


def invented_sales(n: int = 30_000, seed: int = 5) -> pd.DataFrame:
    """Le prix baisse avec la distance au centre et avec la surface, plus un hasard de 8 %."""
    rng = np.random.default_rng(seed)
    places = reference_buildings()[["lon", "lat", "parcel_ids"]].sample(n, replace=True, random_state=seed).reset_index(drop=True)
    lon, lat = round_position(places.lon.to_numpy(), places.lat.to_numpy())
    surface = rng.gamma(3.5, 14, n).clip(9, 200).round()
    month = rng.permutation(np.arange(n) % 60)
    far = np.hypot((lon - CENTRE[0]) * 73, (lat - CENTRE[1]) * 111.2)
    ppm2 = (14_500 * np.exp(-far * 0.09 - np.log(surface / 40) * 0.12 + rng.normal(0, 0.08, n))).clip(3_500, 35_000)
    # Comme dans les vraies données, l'étage n'est connu que pour une partie des ventes.
    floor = np.where(rng.random(n) < 0.3, rng.integers(0, 8, n), np.nan)
    ppm2 = ppm2 * np.exp(np.nan_to_num(0.01 * (floor - 3)))
    first = pd.Timestamp("2021-07-01")
    days = [first + pd.DateOffset(months=int(m)) + pd.Timedelta(days=int(d)) for m, d in zip(month, rng.integers(0, 28, n))]
    return pd.DataFrame({
        "date": days, "month": month, "price": ppm2 * surface, "surface": surface,
        "rooms": np.maximum(1, surface // 22).clip(1, 9).astype(int), "ppm2": ppm2,
        "parcel_id": places.parcel_ids.str.extract(r"(\w+)", expand=False), "address": "", "street": "Rue inventée", "lon": lon, "lat": lat, "floor": floor,
    })[[*COLUMNS, "floor"]]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    # Pas de valeur par défaut : le dossier du site contient peut-être les vraies données.
    parser.add_argument("--out", type=Path, required=True)
    out = parser.parse_args().out
    publish(build_site(invented_sales(), reference_buildings(), RELEASE, date.today().isoformat(), trees=150), out, None)


if __name__ == "__main__":
    main()

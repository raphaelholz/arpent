"""L'étage des ventes, lu dans les diagnostics énergie de l'ADEME.

Les ventes officielles ne le donnent pas. Une fiche est reliée à une vente par l'adresse, la surface et la date :
le lien est probable, pas certain, et il n'est jamais publié.
"""
import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

from .sources import IncompleteDownload

DPE_API = "https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines"
POSTCODES = [str(75000 + i) for i in range(1, 21)] + ["75116"]
FIELDS = ["date_etablissement_dpe", "surface_habitable_logement", "complement_adresse_logement",
          "code_postal_ban", "numero_voie_ban", "nom_rue_ban"]
PAGE = 10_000
TRIES = 4
# Au-delà du 11e, trop peu de ventes pour apprendre : le site propose « 11e et plus ».
MAX_FLOOR = 11
MAX_DAYS = 540
_ORDINAL = r"(?:er|ere|nd|eme|e)?"
_FLOOR = re.compile(rf"\b(\d{{1,2}})\s*{_ORDINAL}\s*et(?:age|\b)|\betage\s*:?\s*(\d{{1,2}})\b")


def _plain(text) -> str:
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower() if isinstance(text, str) else ""


def floor_of(text) -> float:
    text = _plain(text)
    if re.search(r"\brdc\b|\brez\b", text):
        return 0.0
    found = _FLOOR.search(text)
    value = float(found[1] or found[2]) if found else np.nan
    return min(value, MAX_FLOOR) if value <= 40 else np.nan


def address(postcode: pd.Series, number: pd.Series, street: pd.Series) -> pd.Series:
    """Arrondissement, numéro et dernier mot de la rue : les abréviations changent d'un fichier à l'autre."""
    digits = number.astype("string").str.extract(r"^\s*(\d+)", expand=False).fillna("")
    last = {s: (re.findall(r"[a-z0-9]+", _plain(s)) or [""])[-1] for s in street.unique()}
    code = postcode.astype("string").str[:5].replace("75116", "75016").fillna("")
    return (code + "|" + digits + "|" + street.map(last).astype("string")).astype(object)


def _page(url: str) -> dict:
    for attempt in range(1, TRIES + 1):
        try:
            with urllib.request.urlopen(url, timeout=90) as response:
                return json.load(response)
        except (OSError, ValueError):
            if attempt == TRIES:
                raise
            time.sleep(3 * attempt)


def _sheets(postcode: str) -> list[dict]:
    query = f'code_postal_ban:{postcode} AND type_batiment:appartement AND methode_application_dpe:"dpe appartement individuel"'
    page = _page(f"{DPE_API}?{urllib.parse.urlencode({'size': PAGE, 'select': ','.join(FIELDS), 'qs': query})}")
    expected, rows = page["total"], page["results"]
    while page.get("next"):
        page = _page(page["next"])
        rows += page["results"]
    if len(rows) < expected:
        raise IncompleteDownload(f"{postcode} : {len(rows)} diagnostics reçus sur {expected}")
    return rows


def download_floors(dest: Path) -> Path:
    """Toutes les fiches d'appartements de Paris, réduites à l'adresse, la date, la surface et l'étage. Compter 7 minutes."""
    with ThreadPoolExecutor(3) as pool:
        rows = [row for part in pool.map(_sheets, POSTCODES) for row in part]
    raw = pd.DataFrame(rows).reindex(columns=FIELDS)
    table = pd.DataFrame({
        "address": address(raw.code_postal_ban, raw.numero_voie_ban, raw.nom_rue_ban), "date": raw.date_etablissement_dpe,
        "surface": raw.surface_habitable_logement, "floor": raw.complement_adresse_logement.map(floor_of),
    })
    dest.mkdir(parents=True, exist_ok=True)
    path = dest / "etages.csv.gz"
    table.to_csv(path, index=False)
    return path


def read_floors(path: Path) -> pd.DataFrame:
    return pd.read_csv(path)


def add_floor(sales: pd.DataFrame, sheets: pd.DataFrame) -> pd.DataFrame:
    """L'étage n'est retenu que si toutes les fiches possibles, antérieures à la vente, donnent le même."""
    known = sheets[~sheets.address.str.contains("||", regex=False)]
    left = sales[["address", "date", "surface"]].assign(sale=np.arange(len(sales)))
    pairs = left.merge(known, on="address", suffixes=("", "_sheet"))
    days = (pairs.date - pd.to_datetime(pairs.date_sheet)).dt.days
    close = (pairs.surface_sheet - pairs.surface).abs() <= np.maximum(1, 0.03 * pairs.surface)
    found = pairs[days.between(0, MAX_DAYS) & close].groupby("sale").floor.agg(["size", "count", "min", "max"])
    sure = found[(found["count"] == found["size"]) & (found["min"] == found["max"])]["min"]
    return sales.assign(floor=sure.reindex(left.sale).to_numpy(float))

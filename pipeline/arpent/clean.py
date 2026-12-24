"""Des lignes DVF brutes aux ventes d'un seul appartement."""
import re

import numpy as np
import pandas as pd

from .floors import address

MIN_SURFACE = 9
MIN_PPM2, MAX_PPM2 = 3_000, 40_000
LON_STEP, LAT_STEP = 0.0004, 0.0003
FIRST_YEAR, FIRST_MONTH = 2021, 7
COLUMNS = ["date", "month", "price", "surface", "rooms", "ppm2", "parcel_id", "address", "street", "lon", "lat"]
RAW_COLUMNS = [
    "id_mutation", "date_mutation", "nature_mutation", "valeur_fonciere", "adresse_numero", "adresse_nom_voie",
    "code_postal", "id_parcelle",
    "lot1_numero", "type_local", "surface_reelle_bati", "nombre_pieces_principales", "longitude", "latitude",
]

KINDS = {
    "AV": "Avenue", "AVE": "Avenue", "BD": "Boulevard", "PAS": "Passage", "PL": "Place", "VLA": "Villa",
    "VIL": "Villa", "SQ": "Square", "IMP": "Impasse", "ALL": "Allée", "ALLEE": "Allée", "CRS": "Cours",
    "CHE": "Chemin", "CAR": "Carrefour", "CITE": "Cité", "PRV": "Parvis",
}
WORDS = {
    "FBG": "Faubourg", "FG": "Faubourg", "ST": "Saint", "STE": "Sainte", "GAL": "Général", "GEN": "Général",
    "COL": "Colonel", "DOC": "Docteur", "DR": "Docteur", "MAL": "Maréchal", "CDT": "Commandant", "PTE": "Porte",
}
SMALL = {"DE", "DU", "DES", "LA", "LE", "LES", "ET", "AU", "AUX", "EN", "SUR", "SOUS"}


def round_position(lon, lat):
    """Arrondit à une grille d'environ 30 m, la seule position utilisée ensuite."""
    return np.round(np.round(lon / LON_STEP) * LON_STEP, 4), np.round(np.round(lat / LAT_STEP) * LAT_STEP, 4)


def _capital(word: str) -> str:
    return "-".join(part[:1].upper() + part[1:].lower() for part in word.split("-"))


def street_name(raw: str) -> str:
    text = re.sub(r"\b([DL]) (?=[AEIOUYH])", r"\1'", raw.strip().upper())
    shown = []
    for i, word in enumerate(text.split()):
        if i == 0:
            shown.append(KINDS.get(word, _capital(word)))
        elif word in SMALL:
            shown.append(word.lower())
        elif re.match(r"[DL]'.", word):
            shown.append(word[:2].lower() + _capital(WORDS.get(word[2:], word[2:])))
        else:
            shown.append(WORDS.get(word, _capital(word)))
    return " ".join(shown)


def clean_sales(raw: pd.DataFrame) -> pd.DataFrame:
    kind = raw.type_local.fillna("")
    other = kind.eq("Maison") | kind.str.startswith("Local")
    flats = raw[kind.eq("Appartement") & ~raw.id_mutation.isin(raw.id_mutation[other])]
    flats = flats.drop_duplicates(["id_mutation", "id_parcelle", "lot1_numero", "surface_reelle_bati"])
    flats = flats[~flats.id_mutation.duplicated(keep=False) & flats.nature_mutation.eq("Vente")]
    flats = flats.dropna(subset=["valeur_fonciere", "surface_reelle_bati", "longitude", "latitude", "adresse_nom_voie"])

    price, surface = flats.valeur_fonciere.astype(float), flats.surface_reelle_bati.astype(float)
    keep = surface.ge(MIN_SURFACE) & (price / surface.where(surface > 0)).between(MIN_PPM2, MAX_PPM2, inclusive="neither")
    flats, price, surface = flats[keep], price[keep], surface[keep]

    date = pd.to_datetime(flats.date_mutation)
    lon, lat = round_position(flats.longitude.astype(float), flats.latitude.astype(float))
    names = {raw_name: street_name(raw_name) for raw_name in flats.adresse_nom_voie.unique()}
    sales = pd.DataFrame({
        "date": date,
        "month": (date.dt.year - FIRST_YEAR) * 12 + date.dt.month - FIRST_MONTH,
        "price": price, "surface": surface,
        "rooms": flats.nombre_pieces_principales.fillna(0).clip(lower=1).astype(int),
        "ppm2": price / surface, "parcel_id": flats.id_parcelle,
        # Sert seulement à retrouver l'étage ; jamais publiée.
        "address": address(flats.code_postal, flats.adresse_numero, flats.adresse_nom_voie),
        "street": flats.adresse_nom_voie.map(names), "lon": lon, "lat": lat,
    }, columns=COLUMNS)
    return sales.sort_values(["date", "parcel_id", "price"], kind="stable").reset_index(drop=True)


def read_raw(path) -> pd.DataFrame:
    text = {c: str for c in RAW_COLUMNS if c not in
            ("valeur_fonciere", "surface_reelle_bati", "nombre_pieces_principales", "longitude", "latitude")}
    return pd.read_csv(path, usecols=RAW_COLUMNS, dtype=text)

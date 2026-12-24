"""L'étage, lu dans les diagnostics énergie de l'ADEME, améliore-t-il l'estimation ? Depuis pipeline/ : python -m experiences.etage

Il faut data/dpe-appartements.pkl (fiches « dpe appartement individuel » de Paris, jeu dpe03existant de data.ademe.fr).
Le lien entre une fiche et une vente reste sur ce poste : rien n'en est publié.
"""
import re
import unicodedata
from pathlib import Path

import numpy as np
import pandas as pd

from arpent import model
from arpent.buildings import add_building, reference_buildings
from arpent.clean import RAW_COLUMNS, clean_sales, read_raw
from arpent.features import build_features
from arpent.geo import add_quartier, add_stations

RAW, DPE, CACHE = "../data/dvf-paris.csv.gz", "../data/dpe-appartements.pkl", Path("../data/etage-ventes.pkl")
SEEDS = (7, 8, 9)
ORDINAL = r"(?:er|ere|nd|eme|e)?"


def plain(text) -> str:
    return unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode().lower()


def floor_of(text: str) -> float:
    if re.search(r"\brdc\b|\brez\b", text):
        return 0.0
    found = re.search(rf"\b(\d{{1,2}})\s*{ORDINAL}\s*et(?:age|\b)|\betage\s*:?\s*(\d{{1,2}})\b", text)
    value = float(found[1] or found[2]) if found else np.nan
    return value if value <= 30 else np.nan


def address(code, number, street) -> pd.Series:
    """Arrondissement, numéro et dernier mot de la rue : les abréviations changent d'un fichier à l'autre."""
    number = pd.to_numeric(number, errors="coerce").fillna(-1).astype(int).astype(str)
    last = street.fillna("").map(plain).str.replace(r"[^a-z0-9]+", " ", regex=True).str.strip().str.split().str[-1].fillna("")
    return code.astype(str) + "|" + number + "|" + last


def link(sales):
    text = {c: str for c in ("id_parcelle", "adresse_nom_voie", "code_postal", "date_mutation")}
    raw = pd.read_csv(RAW, usecols=[*text, "adresse_numero", "valeur_fonciere", "surface_reelle_bati"], dtype=text).dropna()
    raw["date"] = pd.to_datetime(raw.date_mutation)
    raw["address"] = address(raw.code_postal, raw.adresse_numero, raw.adresse_nom_voie)
    keys = raw.rename(columns={"id_parcelle": "parcel_id", "valeur_fonciere": "price", "surface_reelle_bati": "surface"})
    keys = keys.drop_duplicates(["parcel_id", "date", "price", "surface"])[["parcel_id", "date", "price", "surface", "address"]]
    left = sales.reset_index(names="sale").merge(keys, on=["parcel_id", "date", "price", "surface"], how="left")

    dpe = pd.read_pickle(DPE)
    dpe["floor"] = dpe.complement_adresse_logement.fillna("").map(plain).map(floor_of)
    print(f"{len(dpe)} fiches, étage lisible {dpe.floor.notna().mean():.1%}")
    dpe["address"] = address(dpe.code_postal_ban.astype(str).str[:5].replace("75116", "75016"),
                             dpe.numero_voie_ban.astype(str).str.extract(r"(\d+)")[0], dpe.nom_rue_ban)
    left["address"] = left.address.str.replace("75116|", "75016|", regex=False)
    pairs = left[["sale", "address", "date", "surface"]].merge(
        dpe[["address", "floor", "surface_habitable_logement", "date_etablissement_dpe"]], on="address")
    days = (pairs.date - pd.to_datetime(pairs.date_etablissement_dpe)).dt.days
    size = pairs.surface_habitable_logement.astype(float)
    pairs = pairs[days.between(0, 540) & ((size - pairs.surface).abs() <= np.maximum(1, 0.03 * pairs.surface))]
    found = pairs.groupby("sale").floor.agg(["size", "count", "min", "max"])
    sure = found[(found["count"] == found["size"]) & (found["min"] == found["max"])]["min"]
    print(f"ventes avec au moins une fiche {len(found) / len(sales):.1%}, avec un étage sans ambiguïté {len(sure) / len(sales):.1%}")
    return sales.assign(floor=sure.reindex(sales.index))


def load():
    if CACHE.exists():
        return pd.read_pickle(CACHE)
    sales = link(add_building(add_stations(add_quartier(clean_sales(read_raw(RAW)))), reference_buildings()))
    pair = sales, build_features(sales, sales)
    pd.to_pickle(pair, CACHE)
    return pair


def line(name, estimate, actual):
    ratio = np.log(actual / estimate)
    error = np.abs(estimate / actual - 1)
    print(f"    {name:<34} erreur médiane {np.median(error):.2%}  à 10 % {(error <= .1).mean():.1%}  biais {np.median(ratio):+.1%}")
    return error


def main():
    sales, X = load()
    parts, y = model.split(sales), np.log(sales.ppm2)
    known = sales.floor.notna()
    group = pd.cut(sales.floor, [-1, 0, 1, 3, 5, 40], labels=["rdc", "1er", "2-3", "4-5", "6+"])
    relative = np.log(sales.ppm2 / sales.groupby([sales.quartier, sales.month // 6]).ppm2.transform("median"))
    print(relative.groupby(group, observed=True).agg(["size", "median"]).round(3).T.to_string())

    with_floor = X.assign(floor=sales.floor)
    for title, base, on in (("CHOIX", parts.fit.index, parts.calib.index),
                            ("MESURE FINALE", parts.fit.index.append(parts.calib.index), parts.test.index)):
        def fit(data):
            boosters = [model.lgb.train({**model.PARAMS, "objective": "regression_l1", "seed": s},
                                        model.lgb.Dataset(data.loc[base], y[base]), model.TREES) for s in SEEDS]
            return lambda rows: np.exp(np.mean([b.predict(rows) for b in boosters], axis=0))

        before, after = fit(X), fit(with_floor)
        seen = on[known[on]]
        actual, all_actual = sales.ppm2[seen].to_numpy(), sales.ppm2[on].to_numpy()
        print(f"\n{title}\n  ventes dont l'étage est connu : {len(seen)}")
        old = line("sans étage", before(X.loc[seen]), actual)
        new = line("avec étage", after(with_floor.loc[seen]), actual)
        line("avec étage, champ laissé vide", after(with_floor.loc[seen].assign(floor=np.nan)), actual)
        mixed = with_floor.loc[seen].assign(floor=np.random.default_rng(1).permutation(with_floor.floor[seen]))
        line("étage tiré au hasard (contrôle)", after(mixed), actual)
        rng = np.random.default_rng(2)
        draws = [np.median(new[i]) - np.median(old[i]) for i in (rng.integers(0, len(seen), len(seen)) for _ in range(1000))]
        print(f"    gain {np.median(new) - np.median(old):+.2%}, intervalle à 95 % [{np.quantile(draws, .025):+.2%} ; {np.quantile(draws, .975):+.2%}]")
        for g in group.cat.categories:
            rows = (group[seen] == g).to_numpy()
            print(f"      {g:<4} {rows.sum():>5} ventes : {np.median(old[rows]):.1%} -> {np.median(new[rows]):.1%}")
        print(f"  toutes les ventes : {len(on)}")
        line("sans étage", before(X.loc[on]), all_actual)
        line("avec étage quand il est connu", after(with_floor.loc[on]), all_actual)


if __name__ == "__main__":
    main()

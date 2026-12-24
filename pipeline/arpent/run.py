"""Chaîne complète : télécharger, trier, entraîner, contrôler, publier."""
import argparse
import json
import shutil
import sys
import tempfile
import urllib.request
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from . import model
from .buildings import add_building, reference_buildings
from .clean import clean_sales, read_raw
from .export import compact_model, quartier_stats, sales_columns
from .features import GROUPS, build_features, price_index
from .floors import MAX_FLOOR, add_floor, download_floors, read_floors
from .geo import add_quartier, add_stations, quartiers, reference_stations
from .sources import DvfRelease, download_paris, latest_dvf

MAX_SALES_DROP = 0.20
MAX_ERROR_RISE = 0.02
MAX_FLOOR_DROP = 0.50


class GateFailure(RuntimeError):
    """Les nouveaux résultats ne sont pas publiables ; l'ancienne version reste en place."""


def check_gates(new: dict, previous: dict | None) -> list[str]:
    problems = []
    error, baseline = new["metrics"]["median_ape"], new["metrics"]["baseline_median_ape"]
    if error >= baseline:
        problems.append(f"Le modèle ({error:.1%}) ne bat pas le prix médian du quartier ({baseline:.1%}).")
    if previous:
        if new["nSales"] < previous["nSales"] * (1 - MAX_SALES_DROP):
            problems.append(f"{new['nSales']} ventes contre {previous['nSales']} auparavant.")
        if round(error - previous["metrics"]["median_ape"], 6) > MAX_ERROR_RISE:
            problems.append(f"L'erreur passe de {previous['metrics']['median_ape']:.1%} à {error:.1%}.")
        if new["floorShare"] < previous.get("floorShare", 0) * (1 - MAX_FLOOR_DROP):
            problems.append(f"L'étage n'est retrouvé que pour {new['floorShare']:.1%} des ventes, contre {previous['floorShare']:.1%}.")
    return problems


def previous_meta(url: str) -> dict:
    """Ce qui est en ligne. Toute panne, même « introuvable », arrête la mise à jour : sans elle, pas de comparaison."""
    with urllib.request.urlopen(url, timeout=60) as response:
        return json.load(response)


def is_new(release: DvfRelease, previous: dict | None) -> bool:
    return previous is None or previous["release"] != release.url


def publish(files: dict[str, object], out: Path, previous: dict | None) -> None:
    """Écrit tout à côté, contrôle, puis remplace le dossier d'un coup."""
    problems = check_gates(files["meta.json"], previous)
    if problems:
        raise GateFailure("\n".join(problems))
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        fresh = Path(tmp) / "data"
        for name, content in files.items():
            path = fresh / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
        if out.exists():
            shutil.rmtree(out)
        shutil.move(fresh, out)


INPUTS = ["lon", "lat", "surface", "rooms", "year", "dpe", "height", "levels", "floor"]
PARITY_CASES = 200
MAX_NEIGHBOUR_DISTANCE = 800  # au-delà, le site refuse d'estimer


def _plain(value):
    """Nombre JSON : entier si possible, `null` si inconnu."""
    if pd.isna(value):
        return None
    return int(value) if float(value).is_integer() else float(value)


def _month_label(month: int) -> str:
    return f"{2021 + (month + 6) // 12}-{(month + 6) % 12 + 1:02d}"


def assess(sales: pd.DataFrame, X: pd.DataFrame, trees: int):
    """Règle la fourchette puis mesure l'erreur sur le dernier semestre, jamais vu à l'entraînement."""
    parts = model.split(sales)
    first = model.train(X.loc[parts.fit.index], parts.fit.ppm2, trees)
    margin = model.calibrate(first, X.loc[parts.calib.index], parts.calib.ppm2)
    known = parts.fit.index.append(parts.calib.index)
    trio = model.train(X.loc[known], sales.ppm2[known], trees)
    seen = X.loc[parts.test.index]
    predicted = model.predict(trio, margin, seen)
    metrics = model.evaluate(predicted, parts.test.ppm2, seen.quartier_ppm2)
    metrics |= {"test_from": _month_label(parts.test.month.min()), "test_to": _month_label(parts.test.month.max())}
    detail = parts.test.assign(estimate=predicted.ppm2, baseline=seen.quartier_ppm2)
    return metrics, margin, detail


def _parity(sales, trio, margin, last_month) -> list[dict]:
    rng = np.random.default_rng(11)
    cases = sales.sample(PARITY_CASES * 2, random_state=11, replace=len(sales) < PARITY_CASES * 2).reset_index(drop=True)
    cases["surface"] = rng.uniform(9, 200, len(cases)).round(1)
    cases["rooms"] = np.clip(cases.surface // rng.integers(12, 40, len(cases)), 1, 12).astype(int)
    cases["month"] = last_month
    cases["floor"] = np.where(rng.random(len(cases)) < 0.5, rng.integers(0, MAX_FLOOR + 1, len(cases)), np.nan)
    X = build_features(cases, sales)
    keep = X.index[X.near_dist <= MAX_NEIGHBOUR_DISTANCE][:PARITY_CASES]
    out = model.predict(trio, margin, X.loc[keep])
    return [{"input": {c: _plain(cases.at[i, c]) for c in INPUTS}, **{k: float(v) for k, v in out.loc[i].items()}} for i in keep]


def _buildings_by_quartier(buildings: pd.DataFrame) -> dict[str, list]:
    columns = ["lon", "lat", "year", "dpe", "height", "levels"]
    return {
        f"buildings/{code}.json": [[_plain(v) for v in row] for row in group[columns].to_numpy()]
        for code, group in add_quartier(buildings).groupby("quartier")
    }


def build_site(clean: pd.DataFrame, buildings: pd.DataFrame, release: DvfRelease, checked_at: str,
               trees: int = model.TREES, detail_to: list | None = None) -> dict[str, object]:
    sales = add_building(add_stations(add_quartier(clean)), buildings)
    X = build_features(sales, sales)
    metrics, margin, detail = assess(sales, X, trees)
    if detail_to is not None:
        detail_to.append(detail)
    final = model.train(X, sales.ppm2, trees)
    last_month = int(sales.month.max())
    stats = quartier_stats(sales, last_month)
    zones = json.loads(json.dumps(quartiers()))
    for feature in zones["features"]:
        feature["properties"] |= stats.get(feature["properties"]["code"], {"ppm2": None, "n": 0, "change1y": None})
    # L'étage de référence reste inconnu : un champ laissé vide ne doit rien ajouter ni retirer au prix.
    reference = X[sales.month > last_month - 12].median().fillna(0)
    reference["floor"] = np.nan
    return {
        "meta.json": {
            "release": release.url, "lastSale": str(sales.date.max().date()), "lastMonth": last_month,
            "checkedAt": checked_at, "nSales": len(sales), "metrics": metrics, "margin": margin,
            "index": [None if np.isnan(v) else float(v) for v in price_index(sales)],
            "features": list(X), "groups": GROUPS,
            "reference": {c: None if np.isnan(v) else float(v) for c, v in reference.items()},
            "floorShare": round(float(sales.floor.notna().mean()), 4),
        },
        "quartiers.geojson": zones,
        "sales.json": sales_columns(sales),
        "model.json": {side: compact_model(getattr(final, side)) for side in ("mid", "low", "high")},
        "stations.json": reference_stations()[["name", "lon", "lat"]].to_dict("records"),
        "parity.json": _parity(sales, final, margin, last_month),
        **_buildings_by_quartier(buildings),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Prépare les données et le modèle d'Arpent.")
    parser.add_argument("--out", type=Path, default=Path("../web/public/data"))
    parser.add_argument("--work", type=Path, default=Path("../data"))
    parser.add_argument("--previous-meta", help="adresse du meta.json en ligne ; sans elle, aucune comparaison avec la version précédente")
    parser.add_argument("--raw", type=Path, help="fichier DVF de Paris déjà téléchargé")
    parser.add_argument("--floors", type=Path, help="étages déjà téléchargés")
    parser.add_argument("--check", type=Path, metavar="STATUT", help="dit seulement si une livraison est nouvelle, et l'écrit dans ce fichier")
    args = parser.parse_args()
    previous, release = previous_meta(args.previous_meta) if args.previous_meta else None, latest_dvf()
    if args.check:
        new = is_new(release, previous)
        args.check.parent.mkdir(parents=True, exist_ok=True)
        status = {"checkedAt": date.today().isoformat(), "latestRelease": release.url, "newRelease": new}
        args.check.write_text(json.dumps(status, indent=2) + "\n", encoding="utf-8")
        print(f"new={str(new).lower()}")
        return 0
    raw = args.raw or download_paris(release, args.work)
    sales = add_floor(clean_sales(read_raw(raw)), read_floors(args.floors or download_floors(args.work)))
    details: list[pd.DataFrame] = []
    files = build_site(sales, reference_buildings(), release, date.today().isoformat(), detail_to=details)
    args.work.mkdir(parents=True, exist_ok=True)
    details[0].to_pickle(args.work / "test-detail.pkl")
    print(json.dumps(files["meta.json"]["metrics"], indent=2))
    try:
        publish(files, args.out, previous)
    except GateFailure as failure:
        print(f"Publication refusée :\n{failure}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

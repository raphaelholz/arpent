"""Mise en forme des fichiers lus par le site."""
import numpy as np
import pandas as pd

from .features import MIN_QUARTIER


def sales_columns(sales: pd.DataFrame) -> dict:
    """Seulement les champs publics : ni numéro, ni jour, ni parcelle."""
    ordered = sales.sort_values(["month", "street", "price"], kind="stable")
    code, streets = pd.factorize(ordered.street, sort=True)
    return {
        "lon": ordered.lon.round(4).tolist(), "lat": ordered.lat.round(4).tolist(),
        "month": ordered.month.astype(int).tolist(),
        "surface": [int(v) if v == int(v) else round(v, 2) for v in ordered.surface],
        "rooms": ordered.rooms.astype(int).tolist(),
        "price": [int(v) if v == int(v) else round(v, 2) for v in ordered.price],
        "street": code.tolist(), "streets": list(streets),
    }


def quartier_stats(sales: pd.DataFrame, last_month: int) -> dict[str, dict]:
    def yearly(end):
        window = sales[(sales.month > end - 12) & (sales.month <= end)]
        found = window.groupby("quartier").ppm2.agg(["median", "size"])
        return found["median"].where(found["size"] >= MIN_QUARTIER), found["size"]

    (now, count), (before, _) = yearly(last_month), yearly(last_month - 12)
    out = {}
    for code in sorted(sales.quartier.unique()):
        price, past = now.get(code, np.nan), before.get(code, np.nan)
        out[code] = {
            "ppm2": None if np.isnan(price) else round(price),
            "n": int(count.get(code, 0)),
            "change1y": None if np.isnan(price) or np.isnan(past) else round(price / past - 1, 4),
        }
    return out


def _significant(value: float, digits: int) -> float:
    return float(f"{value:.{digits}g}")


def compact_model(booster) -> list[dict]:
    """Arbres en listes : variable, seuil, enfants, côté si valeur inconnue, valeurs des feuilles.

    Un enfant négatif -k-1 désigne la feuille k.
    """
    trees = []
    for tree in booster.dump_model()["tree_info"]:
        out = {"f": [], "t": [], "l": [], "r": [], "d": [], "v": []}

        def visit(node):
            if "leaf_value" in node:
                out["v"].append(_significant(node["leaf_value"], 8))
                return -len(out["v"])
            here = len(out["f"])
            # Sans valeur manquante à l'apprentissage, LightGBM remplace l'inconnu par zéro.
            left_if_missing = node["default_left"] if node["missing_type"] == "NaN" else 0 <= node["threshold"]
            out["f"].append(node["split_feature"])
            out["t"].append(node["threshold"])
            out["d"].append(int(left_if_missing))
            out["l"].append(0)
            out["r"].append(0)
            out["l"][here] = visit(node["left_child"])
            out["r"][here] = visit(node["right_child"])
            return here

        visit(tree["tree_structure"])
        trees.append(out)
    return trees


def walk(trees: list[dict], rows: np.ndarray) -> np.ndarray:
    """Lecture de référence des arbres exportés, identique à celle du navigateur."""
    total = np.zeros(len(rows))
    for i, row in enumerate(rows):
        for tree in trees:
            node = 0 if tree["f"] else -1
            while node >= 0:
                value = row[tree["f"][node]]
                left = tree["d"][node] if np.isnan(value) else value <= tree["t"][node]
                node = tree["l"][node] if left else tree["r"][node]
            total[i] += tree["v"][-node - 1]
    return total

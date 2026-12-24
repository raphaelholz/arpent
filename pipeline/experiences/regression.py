"""Compare une régression au modèle du site, sur les mêmes ventes. Depuis pipeline/ : python -m experiences.regression

La forme de la régression se choisit sur l'avant-dernier semestre ; le dernier ne sert qu'à la mesure finale.
"""
import numpy as np
import pandas as pd

from arpent import model
from arpent.buildings import add_building, reference_buildings
from arpent.clean import clean_sales, read_raw
from arpent.features import build_features, price_index
from arpent.geo import add_quartier, add_stations


def dummies(values, levels):
    return np.column_stack([(values == v).astype(float) for v in levels])


def design(X, sales, rich):
    """Colonnes de la régression. Les inconnues sont remplacées par une valeur neutre et signalées à part."""
    n, surface = len(X), np.log(X.surface.to_numpy())
    index = np.log(sales.month.map(price_index(sales)).to_numpy(float))
    level = np.where(np.isnan(index), np.nanmin(index), index)
    rooms = np.minimum(X.rooms.to_numpy(), 6)
    year, dpe = X.year.to_numpy(), X.dpe.to_numpy()
    parts = [np.ones(n), level, surface, surface**2, dummies(rooms, [1, 2, 4, 5, 6]),
             dummies(np.digitize(np.nan_to_num(year), [1, 1850, 1915, 1945, 1970, 1990, 2010]), range(1, 8)),
             dummies(np.nan_to_num(dpe), range(1, 8))]
    if not rich:
        return np.column_stack(parts + [dummies(sales.quartier.to_numpy(), sorted(sales.quartier.unique())[1:])])
    near = np.log(X.near_ppm2.fillna(X.quartier_ppm2)).to_numpy() - level
    around = np.log(X.quartier_ppm2.fillna(X.near_ppm2)).to_numpy() - level
    known = ~np.isnan(near)
    near, around = np.nan_to_num(near), np.nan_to_num(around)
    station = np.log1p(X.station_m.to_numpy())
    return np.column_stack(parts + [
        ~known, near, around, near * surface, near**2, station, X.stations_500m.to_numpy(),
        X.height.isna(), np.nan_to_num(X.height.to_numpy()), dummies(X.arr.to_numpy(), range(2, 21))])


def fit(A, y, absolute, ridge=1.0):
    """Moindres carrés, ou régression médiane (écarts absolus) par repondération."""
    weight, penalty = np.ones(len(y)), ridge * np.eye(A.shape[1])
    penalty[0, 0] = 0
    for _ in range(30 if absolute else 1):
        beta = np.linalg.solve(A.T @ (A * weight[:, None]) + penalty, A.T @ (y * weight))
        weight = 1 / np.maximum(np.abs(y - A @ beta), 0.02)
    return beta


def score(log_estimate, actual):
    error = np.abs(np.exp(log_estimate) - actual) / actual
    return f"erreur médiane {np.median(error):.2%}  à 10 % {(error <= .1).mean():.1%}  à 20 % {(error <= .2).mean():.1%}"


def main():
    sales = add_building(add_stations(add_quartier(clean_sales(read_raw("../data/dvf-paris.csv.gz")))), reference_buildings())
    # Comparaison à données égales : la régression ne connaît pas l'étage, les arbres non plus.
    X = build_features(sales.assign(floor=np.nan), sales)
    parts = model.split(sales)
    position = pd.Series(np.arange(len(sales)), index=sales.index)
    y, months = np.log(sales.ppm2.to_numpy(float)), sales.month.to_numpy()
    learn, check, test = (position[p.index].to_numpy() for p in parts)
    designs = {"simple (quartier, surface, pièces, immeuble)": design(X, sales, False), "riche (+ ventes voisines, métro)": design(X, sales, True)}

    def trees(rows, on):
        target = y[rows]
        return model.lgb.train({**model.PARAMS, "objective": "regression_l1"}, model.lgb.Dataset(X.iloc[rows], target), model.TREES).predict(X.iloc[on])

    for title, base, on in (("CHOIX", learn, check), ("MESURE FINALE", np.r_[learn, check], test)):
        actual = np.exp(y[on])
        print(f"\n{title} : {len(on)} ventes, mois {months[on].min()} à {months[on].max()}")
        print("  prix du quartier".ljust(66), score(np.log(X.quartier_ppm2.to_numpy()[on]), actual))
        lines = {}
        for name, A in designs.items():
            for absolute in (False, True):
                for since, span in ((0, "tout"), (base.size and months[base].max() - 23, "24 derniers mois")):
                    rows = base[months[base] >= since]
                    label = f"régression {name}, {'médiane' if absolute else 'moyenne'}, {span}"
                    lines[label] = A[on] @ fit(A[rows], y[rows], absolute)
                    print(" ", label.ljust(88), score(lines[label], actual))
        lgbm = trees(base, on)
        print("  modèle du site (arbres)".ljust(66), score(lgbm, actual))
        for label, line in lines.items():
            if "riche" in label and "médiane" in label:
                print("  moitié arbres, moitié", label.ljust(60), score((lgbm + line) / 2, actual))


if __name__ == "__main__":
    main()

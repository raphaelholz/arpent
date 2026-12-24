"""L'étage, lu dans les diagnostics énergie de l'ADEME, améliore-t-il l'estimation ? Depuis pipeline/ : python -m experiences.etage

Il faut data/etages.csv.gz, écrit par arpent.floors.download_floors.
Le lien entre une fiche et une vente reste sur ce poste : rien n'en est publié.
"""
import numpy as np
import pandas as pd

from arpent import model
from arpent.buildings import add_building, reference_buildings
from arpent.clean import clean_sales, read_raw
from arpent.features import build_features
from arpent.floors import add_floor, read_floors
from arpent.geo import add_quartier, add_stations

SEEDS = (7, 8, 9)


def load():
    sheets = read_floors("../data/etages.csv.gz")
    sales = add_floor(clean_sales(read_raw("../data/dvf-paris.csv.gz")), sheets)
    print(f"{len(sheets)} fiches, étage lisible {sheets.floor.notna().mean():.1%} ; étage retrouvé pour {sales.floor.notna().mean():.1%} des ventes")
    sales = add_building(add_stations(add_quartier(sales)), reference_buildings())
    return sales, build_features(sales, sales)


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

    with_floor, X = X, X.drop(columns="floor")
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

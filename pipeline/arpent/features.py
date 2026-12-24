"""Variables du modèle, sans jamais regarder les ventes du mois ou après.

Le navigateur refait exactement ces calculs (web/src/lib/features.ts) : toute
modification ici doit y être reportée.
"""
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

from .clean import LAT_STEP, LON_STEP

BUILDING_FEATURES = ["year", "dpe", "height", "levels"]
GROUPS = {
    "emplacement": ["lon", "lat", "arr", "quartier_ppm2", "near_ppm2", "near_dist", "station_m", "stations_500m"],
    "taille": ["surface", "rooms", "surface_per_room"],
    "immeuble": BUILDING_FEATURES,
    "etage": ["floor"],
    "periode": ["month"],
}
WINDOW = 24
NEIGHBOURS = 20
MIN_QUARTIER = 10
# Pas de la grille des positions, en mètres (1° = 73 000 m en longitude, 111 200 m en latitude à Paris).
X_STEP, Y_STEP = 29.2, 33.36


def price_index(sales: pd.DataFrame) -> pd.Series:
    """Pour chaque mois, prix médian au m² des trois mois précédents."""
    months, ppm2 = sales.month.to_numpy(), sales.ppm2.to_numpy()
    values = {}
    for month in range(int(months.max()) + 2):
        recent = ppm2[(months >= month - 3) & (months < month)]
        values[month] = float(np.median(recent)) if len(recent) else np.nan
    return pd.Series(values, name="index")


def _cells(df):
    return np.rint(df.lon.to_numpy() / LON_STEP), np.rint(df.lat.to_numpy() / LAT_STEP)


def _neighbours(tx, ty, hx, hy, h_month, h_ppm2, indexed):
    """Médiane indexée et distance de la 20e vente la plus proche, pour chaque cellule cible."""
    size = len(tx)
    price, dist = np.full(size, np.nan), np.full(size, np.nan)
    if len(hx) < NEIGHBOURS:
        return price, dist
    tree = cKDTree(np.column_stack([hx * X_STEP, hy * Y_STEP]))
    cells, inverse = np.unique(np.column_stack([tx, ty]), axis=0, return_inverse=True)
    points = cells * [X_STEP, Y_STEP]
    reach = tree.query(points, k=NEIGHBOURS)[0][:, -1]
    cell_price, cell_dist = np.empty(len(cells)), np.empty(len(cells))
    for i, found in enumerate(tree.query_ball_point(points, reach + 0.01)):
        found = np.asarray(found)
        dx, dy = (hx[found] - cells[i, 0]) * X_STEP, (hy[found] - cells[i, 1]) * Y_STEP
        square = dx * dx + dy * dy
        order = np.lexsort((h_ppm2[found], -h_month[found], square))[:NEIGHBOURS]
        cell_price[i] = np.median(indexed[found[order]])
        cell_dist[i] = np.sqrt(square[order[-1]])
    inverse = inverse.ravel()
    return cell_price[inverse], cell_dist[inverse]


def build_features(targets: pd.DataFrame, history: pd.DataFrame) -> pd.DataFrame:
    index = price_index(history)
    h_index = history.month.map(index).to_numpy(float)
    known = ~np.isnan(h_index)
    history, h_index = history[known], h_index[known]
    h_month, h_ppm2 = history.month.to_numpy(), history.ppm2.to_numpy(float)
    h_quartier = history.quartier.to_numpy()
    hx, hy = _cells(history)
    tx, ty = _cells(targets)
    t_month, t_quartier = targets.month.to_numpy(), targets.quartier.to_numpy()

    near, dist, around = (np.full(len(targets), np.nan) for _ in range(3))
    for month in np.unique(t_month):
        rows = np.flatnonzero(t_month == month)
        window = np.flatnonzero((h_month < month) & (h_month >= month - WINDOW))
        if not len(window):
            continue
        level = index.get(month, np.nan)
        indexed = h_ppm2[window] * level / h_index[window]
        near[rows], dist[rows] = _neighbours(
            tx[rows], ty[rows], hx[window], hy[window], h_month[window], h_ppm2[window], indexed)
        by_quartier = pd.Series(indexed).groupby(h_quartier[window]).agg(["median", "size"])
        medians = by_quartier["median"].where(by_quartier["size"] >= MIN_QUARTIER)
        around[rows] = pd.Series(t_quartier[rows]).map(medians).to_numpy(float)

    out = targets.assign(quartier_ppm2=around, near_ppm2=near, near_dist=dist,
                         surface_per_room=targets.surface / targets.rooms)
    return out[sum(GROUPS.values(), [])].astype(float)

import { cellLat, cellLon, cellX, cellY, metres, X_STEP, Y_STEP } from "./geo";
import { median } from "./market";
import type { Meta, Quartiers, Sales, Station } from "./types";

/** Mêmes définitions que pipeline/arpent/features.py : modifier l'un oblige à modifier l'autre. */
export const WINDOW = 24;
const NEIGHBOURS = 20;
const MIN_QUARTIER = 10;
export const MAX_FLOOR = 11;

export interface Property {
  lon: number; lat: number; surface: number; rooms: number;
  year?: number | null; dpe?: number | null; height?: number | null; levels?: number | null;
  /** 0 pour le rez-de-chaussée, `MAX_FLOOR` pour tous les étages au-delà. */
  floor?: number | null;
}

/** Prix des 20 ventes les plus proches, ramenés au mois visé. */
export function neighbours(sales: Sales, cx: number, cy: number, month: number, index: Meta["index"]) {
  const level = index[month] ?? NaN;
  // Les 20 meilleures, triées : distance, puis mois récent, puis prix bas.
  const best: { square: number; month: number; ppm2: number }[] = [];
  const before = (a: typeof best[number], b: typeof best[number]) =>
    a.square - b.square || b.month - a.month || a.ppm2 - b.ppm2;
  for (let i = 0; i < sales.size; i++) {
    const m = sales.month[i];
    if (m >= month || m < month - WINDOW || index[m] == null) continue;
    const dx = (sales.cx[i] - cx) * X_STEP, dy = (sales.cy[i] - cy) * Y_STEP, square = dx * dx + dy * dy;
    if (best.length === NEIGHBOURS && square > best[NEIGHBOURS - 1].square) continue;
    const sale = { square, month: m, ppm2: sales.ppm2[i] };
    let at = best.length;
    while (at > 0 && before(sale, best[at - 1]) < 0) at--;
    best.splice(at, 0, sale);
    if (best.length > NEIGHBOURS) best.pop();
  }
  if (best.length < NEIGHBOURS) return { price: NaN, dist: NaN };
  return {
    price: median(Float64Array.from(best, s => (s.ppm2 * level) / index[s.month]!)),
    dist: Math.sqrt(best[NEIGHBOURS - 1].square),
  };
}

function quartierPrice(sales: Sales, zone: number, month: number, index: Meta["index"]): number {
  const level = index[month] ?? NaN, values: number[] = [];
  for (let i = 0; i < sales.size; i++) {
    const m = sales.month[i];
    if (sales.quartier[i] !== zone || m >= month || m < month - WINDOW || index[m] == null) continue;
    values.push((sales.ppm2[i] * level) / index[m]!);
  }
  return values.length < MIN_QUARTIER ? NaN : median(Float64Array.from(values));
}

export function propertyFeatures(
  p: Property, zone: number, sales: Sales, quartiers: Quartiers, stations: Station[], meta: Meta,
): Record<string, number> {
  const cx = cellX(p.lon), cy = cellY(p.lat), lon = cellLon(cx), lat = cellLat(cy);
  const near = neighbours(sales, cx, cy, meta.lastMonth, meta.index);
  const distances = stations.map(s => metres(lon, lat, s.lon, s.lat));
  return {
    lon, lat, arr: quartiers.features[zone].properties.arr,
    quartier_ppm2: quartierPrice(sales, zone, meta.lastMonth, meta.index),
    near_ppm2: near.price, near_dist: near.dist,
    station_m: Math.min(...distances), stations_500m: distances.filter(d => d <= 500).length,
    surface: p.surface, rooms: p.rooms, surface_per_room: p.surface / p.rooms,
    year: p.year ?? NaN, dpe: p.dpe ?? NaN, height: p.height ?? NaN, levels: p.levels ?? NaN, floor: p.floor ?? NaN,
    month: meta.lastMonth,
  };
}

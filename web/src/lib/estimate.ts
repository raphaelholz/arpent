import { neighbours, propertyFeatures, WINDOW, type Property } from "./features";
import { cellLat, cellLon, cellX, cellY, quartierFinder, X_STEP, Y_STEP } from "./geo";
import { predictLog } from "./model";
import type { GroupName, Meta, Model, Quartiers, Sales, Station } from "./types";

export type { Property } from "./features";

/** Au-delà, les ventes connues sont trop loin pour parler du bien. */
const MAX_NEIGHBOUR_DISTANCE = 800;
const COMPARABLES = 8;
const COMPARABLE_DISTANCE = 500;
const COMPARABLE_SURFACE = 0.25;

export interface Context {
  meta: Meta; model: Model; sales: Sales; quartiers: Quartiers; stations: Station[];
  zoneOf: (lon: number, lat: number) => number;
}
export interface Comparable {
  street: string; month: number; surface: number; rooms: number; price: number; ppm2: number;
  distance: number; lon: number; lat: number;
}
export interface Estimate {
  price: number; ppm2: number; low: number; high: number;
  /** Prix au m² d'un appartement parisien typique, point de départ des contributions. */
  reference: number;
  contributions: Record<GroupName, number>;
  comparables: Comparable[];
}
export type EstimateError = { error: "hors-paris" | "trop-isole" };

export function createContext(parts: Omit<Context, "zoneOf">): Context {
  return { ...parts, zoneOf: quartierFinder(parts.quartiers) };
}

/** Part exacte de chaque groupe (valeurs de Shapley) : moyenne de son effet sur tous les ordres possibles. */
function shapley(names: GroupName[], value: (chosen: number) => number): Record<GroupName, number> {
  const n = names.length;
  const factorial = (k: number): number => (k < 2 ? 1 : k * factorial(k - 1));
  const bits = (mask: number): number => (mask ? (mask & 1) + bits(mask >> 1) : 0);
  const values = Array.from({ length: 1 << n }, (_, mask) => value(mask));
  return Object.fromEntries(names.map((name, g) => {
    let share = 0;
    for (let mask = 0; mask < 1 << n; mask++) {
      if (mask & (1 << g)) continue;
      const size = bits(mask);
      share += ((factorial(size) * factorial(n - size - 1)) / factorial(n)) * (values[mask | (1 << g)] - values[mask]);
    }
    return [name, share];
  })) as Record<GroupName, number>;
}

function findComparables({ sales, meta }: Context, p: Property): Comparable[] {
  const cx = cellX(p.lon), cy = cellY(p.lat), found: { i: number; distance: number }[] = [];
  for (let i = 0; i < sales.size; i++) {
    if (sales.month[i] <= meta.lastMonth - WINDOW) continue;
    if (Math.abs(sales.surface[i] / p.surface - 1) > COMPARABLE_SURFACE) continue;
    const distance = Math.hypot((sales.cx[i] - cx) * X_STEP, (sales.cy[i] - cy) * Y_STEP);
    if (distance <= COMPARABLE_DISTANCE) found.push({ i, distance });
  }
  found.sort((a, b) => a.distance - b.distance || sales.month[b.i] - sales.month[a.i]);
  return found.slice(0, COMPARABLES).map(({ i, distance }) => ({
    street: sales.streets[sales.street[i]], month: sales.month[i], surface: sales.surface[i], rooms: sales.rooms[i],
    price: sales.price[i], ppm2: sales.ppm2[i], distance, lon: cellLon(sales.cx[i]), lat: cellLat(sales.cy[i]),
  }));
}

export function estimate(p: Property, ctx: Context): Estimate | EstimateError {
  const { meta, model, sales, quartiers, stations } = ctx;
  const zone = ctx.zoneOf(p.lon, p.lat);
  if (zone < 0) return { error: "hors-paris" };
  const { dist } = neighbours(sales, cellX(p.lon), cellY(p.lat), meta.lastMonth, meta.index);
  if (!(dist <= MAX_NEIGHBOUR_DISTANCE)) return { error: "trop-isole" };

  const own = propertyFeatures(p, zone, sales, quartiers, stations, meta);
  const row = meta.features.map(f => own[f]);
  const names = Object.keys(meta.groups) as GroupName[];
  const groupOf = meta.features.map(f => names.findIndex(g => meta.groups[g].includes(f)));
  const mixed = (chosen: number) =>
    Math.exp(predictLog(model.mid, row.map((v, i) => (chosen & (1 << groupOf[i]) ? v : meta.reference[meta.features[i]] ?? NaN))));

  const mid = predictLog(model.mid, row);
  const low = Math.min(predictLog(model.low, row) - meta.margin, mid);
  const high = Math.max(predictLog(model.high, row) + meta.margin, mid);
  const ppm2 = Math.exp(mid);
  return {
    price: ppm2 * p.surface, ppm2, low: Math.exp(low) * p.surface, high: Math.exp(high) * p.surface,
    reference: mixed(0), contributions: shapley(names, mixed), comparables: findComparables(ctx, p),
  };
}

export function askingGap(asking: number, e: Estimate): { pct: number; position: "sous" | "dans" | "au-dessus" } {
  return {
    pct: asking / e.price - 1,
    position: asking < e.low ? "sous" : asking > e.high ? "au-dessus" : "dans",
  };
}

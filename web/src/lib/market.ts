import { cellLat, cellLon, cellX, cellY, quartierFinder } from "./geo";
import type { Quartiers, Sales, SalesFile } from "./types";

export const MIN_SALES = 10;
/** Dans les filtres, « 5 » veut dire 5 pièces et plus, et la surface maximale n'a pas de plafond. */
export const ROOMS_OPEN = 5;
export const SURFACE_OPEN = 300;

export interface Filters { from: number; to: number; surface: [number, number]; rooms: number[] }
export interface Point { month: number; ppm2: number | null }
export interface Summary { n: number; ppm2: number | null; change1y: number | null }
export interface Stats extends Summary { series: Point[] }

export function prepareSales(file: SalesFile, quartiers: Quartiers): Sales {
  const size = file.price.length;
  const find = quartierFinder(quartiers);
  const cells = new Map<number, number>();
  const sales: Sales = {
    first: file.month.reduce((a, b) => Math.min(a, b), Infinity), size, month: Uint8Array.from(file.month), surface: Float64Array.from(file.surface), rooms: Uint8Array.from(file.rooms),
    price: Float64Array.from(file.price), ppm2: new Float64Array(size), cx: new Int32Array(size), cy: new Int32Array(size),
    quartier: new Int16Array(size), codes: quartiers.features.map(f => f.properties.code),
    street: Uint16Array.from(file.street), streets: file.streets,
  };
  for (let i = 0; i < size; i++) {
    const cx = cellX(file.lon[i]), cy = cellY(file.lat[i]), key = cx * 1_000_000 + cy;
    let zone = cells.get(key);
    if (zone === undefined) cells.set(key, (zone = find(cellLon(cx), cellLat(cy))));
    sales.cx[i] = cx;
    sales.cy[i] = cy;
    sales.quartier[i] = zone;
    sales.ppm2[i] = sales.price[i] / sales.surface[i];
  }
  return sales;
}

/** Trie sur place. */
export function median(values: Float64Array): number {
  values.sort();
  const middle = values.length >> 1;
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

class Bucket {
  private values = new Float64Array(64);
  size = 0;
  push(value: number) {
    if (this.size === this.values.length) {
      const wider = new Float64Array(this.size * 2);
      wider.set(this.values);
      this.values = wider;
    }
    this.values[this.size++] = value;
  }
  median(): number | null {
    return this.size < MIN_SALES ? null : median(this.values.slice(0, this.size));
  }
}

export function matches(sales: Sales, i: number, f: Filters): boolean {
  const surface = sales.surface[i], rooms = Math.min(sales.rooms[i], ROOMS_OPEN);
  return surface >= f.surface[0] && (f.surface[1] >= SURFACE_OPEN || surface <= f.surface[1]) &&
    (f.rooms.length === 0 || f.rooms.includes(rooms));
}

const change = (now: number | null, before: number | null) => (now === null || before === null ? null : now / before - 1);

export function marketStats(sales: Sales, filters: Filters, quartier?: string): Stats {
  const zone = quartier === undefined ? -1 : sales.codes.indexOf(quartier);
  const period = new Bucket(), now = new Bucket(), before = new Bucket();
  const quarters = Array.from({ length: Math.floor((filters.to - filters.from) / 3) + 1 }, () => new Bucket());
  for (let i = 0; i < sales.size; i++) {
    if ((quartier !== undefined && sales.quartier[i] !== zone) || !matches(sales, i, filters)) continue;
    const month = sales.month[i], ppm2 = sales.ppm2[i];
    if (month > filters.to) continue;
    if (month > filters.to - 12) now.push(ppm2);
    else if (month > filters.to - 24) before.push(ppm2);
    if (month < filters.from) continue;
    period.push(ppm2);
    quarters[Math.floor((month - filters.from) / 3)].push(ppm2);
  }
  return {
    n: period.size, ppm2: period.median(), change1y: change(now.median(), before.median()),
    series: quarters.map((q, i) => ({ month: filters.from + 3 * i, ppm2: q.median() })),
  };
}

export function byQuartier(sales: Sales, filters: Filters): Map<string, Summary> {
  const zones = sales.codes.map(() => ({ period: new Bucket(), now: new Bucket(), before: new Bucket() }));
  for (let i = 0; i < sales.size; i++) {
    const zone = zones[sales.quartier[i]], month = sales.month[i];
    if (!zone || month > filters.to || !matches(sales, i, filters)) continue;
    if (month > filters.to - 12) zone.now.push(sales.ppm2[i]);
    else if (month > filters.to - 24) zone.before.push(sales.ppm2[i]);
    if (month >= filters.from) zone.period.push(sales.ppm2[i]);
  }
  return new Map(zones.map((z, i) => [sales.codes[i], {
    n: z.period.size, ppm2: z.period.median(), change1y: change(z.now.median(), z.before.median()),
  }]));
}

/** Évolution de chaque courbe depuis le premier trimestre où toutes ont un prix, pour les comparer à égalité. */
export function sinceStart(main: Point[], other: Point[] | null = null) {
  const base = main.findIndex((p, i) => p.ppm2 !== null && (!other || other[i].ppm2 !== null));
  if (base < 0) return null;
  const relative = (points: Point[]) =>
    points.map((p, i) => ({ month: p.month, ppm2: i < base ? null : change(p.ppm2, points[base].ppm2) }));
  return { from: main[base].month, main: relative(main), other: other && relative(other) };
}

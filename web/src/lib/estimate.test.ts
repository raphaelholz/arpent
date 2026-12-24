import { existsSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { askingGap, createContext, estimate, type Context, type Estimate } from "./estimate";
import { QUARTIERS, salesFile, times, type FakeSale } from "./fixtures";
import { prepareSales } from "./market";
import type { Meta, Model, Tree } from "./types";

const FEATURES = ["lon", "lat", "arr", "quartier_ppm2", "near_ppm2", "near_dist", "station_m", "stations_500m",
  "surface", "rooms", "surface_per_room", "floor", "month"];
const at = (name: string) => FEATURES.indexOf(name);

/** Un arbre à une seule coupure : `below` si la variable est sous le seuil ou inconnue. */
const stump = (name: string, threshold: number, below: number, above: number): Tree =>
  ({ f: [at(name)], t: [threshold], l: [-1], r: [-2], d: [1], v: [below, above] });

const BASE = Math.log(10_000);
const model: Model = {
  mid: [stump("near_ppm2", 9500, BASE - 0.2, BASE), stump("surface", 30, 0.1, 0), stump("station_m", 400, 0.02, 0), stump("floor", 3, 0, 0.05)],
  low: [stump("surface", 30, BASE - 0.3, BASE - 0.2)],
  high: [stump("surface", 30, BASE + 0.3, BASE + 0.2)],
};

const meta: Meta = {
  release: "r", lastSale: "2026-06-30", lastMonth: 59, checkedAt: "2026-12-23", nSales: 0, floorShare: 0,
  metrics: {} as Meta["metrics"], margin: 0.05, index: times(61, 10_000), features: FEATURES,
  groups: { emplacement: FEATURES.slice(0, 8), taille: FEATURES.slice(8, 11), immeuble: [], etage: ["floor"], periode: ["month"] },
  reference: { ...Object.fromEntries(FEATURES.map(f => [f, { near_ppm2: 9000, surface: 40, station_m: 500 }[f] ?? 0])), floor: null },
};

function context(rows: FakeSale[]): Context {
  const sales = prepareSales(salesFile(rows), QUARTIERS);
  return createContext({ meta, model, sales, quartiers: QUARTIERS, stations: [{ name: "A", lon: 2.3552, lat: 48.856 }] });
}
const HERE = { lon: 2.3552, lat: 48.855, surface: 25, rooms: 1 };
const ctx = context(times(25, { month: 50 }));
const ok = (r: ReturnType<typeof estimate>): Estimate => { if ("error" in r) throw new Error(r.error); return r; };

test("prix, fourchette et marge", () => {
  const e = ok(estimate(HERE, ctx));
  expect(e.ppm2).toBeCloseTo(10_000 * Math.exp(0.12), 6);
  expect(e.price).toBeCloseTo(25 * e.ppm2, 6);
  expect(e.low).toBeCloseTo(25 * 10_000 * Math.exp(-0.35), 6);
  expect(e.high).toBeCloseTo(25 * 10_000 * Math.exp(0.35), 6);
});

test("les contributions font l'écart au bien typique", () => {
  const e = ok(estimate(HERE, ctx));
  const sum = Object.values(e.contributions).reduce((a, b) => a + b, 0);
  expect(e.reference).toBeCloseTo(10_000 * Math.exp(-0.2), 6);
  expect(sum).toBeCloseTo(e.ppm2 - e.reference, 6);
  expect(e.contributions.taille).toBeGreaterThan(0);
  expect(e.contributions.periode).toBe(0);
});

test("étage inconnu : aucun effet ; étage donné : son propre effet", () => {
  const blank = ok(estimate(HERE, ctx)), fifth = ok(estimate({ ...HERE, floor: 5 }, ctx));
  expect(blank.contributions.etage).toBe(0);
  expect(fifth.contributions.etage).toBeGreaterThan(0);
  expect(fifth.ppm2).toBeCloseTo(blank.ppm2 * Math.exp(0.05), 6);
  expect(fifth.reference).toBe(blank.reference);
});

test("hors de Paris", () => expect(estimate({ ...HERE, lon: 2.2 }, ctx)).toEqual({ error: "hors-paris" }));

test("20e vente à plus de 800 m", () =>
  expect(estimate({ ...HERE, lon: 2.3692, lat: 48.8595 }, ctx)).toEqual({ error: "trop-isole" }));

test("moins de 20 ventes connues", () =>
  expect(estimate(HERE, context(times(19, {})))).toEqual({ error: "trop-isole" }));

describe("comparables", () => {
  const surfaces = (rows: FakeSale[]) =>
    ok(estimate(HERE, context([...times(20, { surface: 100 }), ...rows]))).comparables.map(c => c.surface);
  test("surface à 25 % près", () =>
    expect(surfaces([{ surface: 18 }, { surface: 19 }, { surface: 31 }, { surface: 32 }]).sort()).toEqual([19, 31]));
  test("moins de 24 mois et moins de 500 m", () =>
    expect(surfaces([{ surface: 25, month: 35 }, { surface: 26, month: 36 }, { surface: 24, lat: 48.8595 }, { surface: 27, lat: 48.8592 }])).toEqual([26, 27]));
  test("8 au plus, les plus proches d'abord", () => {
    const found = surfaces([...times(8, { surface: 25 }), { surface: 24, lat: 48.8562 }]);
    expect(found).toEqual(times(8, 25));
  });
});

test("position du prix demandé", () => {
  const e = ok(estimate(HERE, ctx));
  expect(askingGap(e.high + 1, e).position).toBe("au-dessus");
  expect(askingGap(e.low - 1, e).position).toBe("sous");
  expect(askingGap(e.price * 1.1, e)).toMatchObject({ position: "dans" });
  expect(askingGap(e.price * 1.1, e).pct).toBeCloseTo(0.1);
});

const DATA = new URL("../../public/data/", import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(new URL(name, DATA), "utf-8"));

describe.runIf(existsSync(new URL("parity.json", DATA)))("vraies données", () => {
  const load = () => {
    const quartiers = read("quartiers.geojson");
    return createContext({
      meta: read("meta.json"), model: read("model.json"), quartiers, stations: read("stations.json"),
      sales: prepareSales(read("sales.json"), quartiers),
    });
  };
  test("même prix que Python sur 200 biens, à 0,1 % près, en moins de 100 ms (médiane)", { timeout: 30_000 }, () => {
    const real = load();
    const cases = read("parity.json") as { input: Parameters<typeof estimate>[0]; ppm2: number; low: number; high: number }[];
    expect(cases).toHaveLength(200);
    const times: number[] = [];
    for (const { input, ppm2, low, high } of cases) {
      const start = performance.now(), e = ok(estimate(input, real));
      times.push(performance.now() - start);
      expect(Math.abs(e.ppm2 / ppm2 - 1)).toBeLessThan(0.001);
      expect(Math.abs(e.low / input.surface / low - 1)).toBeLessThan(0.001);
      expect(Math.abs(e.high / input.surface / high - 1)).toBeLessThan(0.001);
    }
    expect(times.sort((a, b) => a - b)[100]).toBeLessThan(100);
  });
});

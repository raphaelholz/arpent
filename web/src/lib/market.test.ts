import { expect, test } from "vitest";
import { QUARTIERS, salesFile, times, type FakeSale } from "./fixtures";
import { byQuartier, marketStats, prepareSales, type Filters } from "./market";

const load = (rows: FakeSale[]) => prepareSales(salesFile(rows), QUARTIERS);
const all: Filters = { from: 48, to: 59, surface: [9, 300], rooms: [] };

test("9 ventes : pas de médiane", () => {
  const stats = marketStats(load(times(9, {})), all);
  expect(stats.n).toBe(9);
  expect(stats.ppm2).toBeNull();
});

test("10 ventes : médiane", () => expect(marketStats(load(times(10, {})), all).ppm2).toBe(10_000));

test("médiane d'un nombre pair de ventes", () =>
  expect(marketStats(load([...times(5, { ppm2: 9000 }), ...times(5, { ppm2: 10_000 })]), all).ppm2).toBe(9500));

test("aucune vente : aucun NaN", () => {
  const stats = marketStats(load([]), all);
  expect(stats).toMatchObject({ n: 0, ppm2: null, change1y: null });
  expect(stats.series.every(p => p.ppm2 === null)).toBe(true);
});

test("évolution : 12 derniers mois contre les 12 précédents", () => {
  const sales = load([...times(10, { month: 47, ppm2: 10_000 }), ...times(10, { month: 48, ppm2: 10_500 })]);
  expect(marketStats(sales, all).change1y).toBeCloseTo(0.05);
});

test("période, surface et pièces se combinent", () => {
  const sales = load([
    ...times(3, { rooms: 2, surface: 40 }), { rooms: 3, surface: 40 }, { rooms: 2, surface: 60 }, { month: 10 },
  ]);
  expect(marketStats(sales, { ...all, rooms: [2], surface: [30, 50] }).n).toBe(3);
});

test("5 pièces regroupe 5 et plus", () =>
  expect(marketStats(load([{ rooms: 5 }, { rooms: 8 }, { rooms: 4 }]), { ...all, rooms: [5] }).n).toBe(2));

test("300 m² à la borne haute inclut les plus grands", () =>
  expect(marketStats(load([{ surface: 450 }]), all).n).toBe(1));

test("la courbe donne un point par trimestre", () =>
  expect(marketStats(load(times(10, { month: 49 })), all).series).toEqual([
    { month: 48, ppm2: 10_000 }, { month: 51, ppm2: null }, { month: 54, ppm2: null }, { month: 57, ppm2: null },
  ]));

test("le premier mois connu suit les données, sans rester à juillet 2021", () =>
  expect(load([{ month: 18 }, { month: 40 }]).first).toBe(18));

test("les quartiers sont séparés", () => {
  const sales = load([...times(12, { lon: 2.3552, ppm2: 9000 }), ...times(3, { lon: 2.3652 })]);
  const map = byQuartier(sales, all);
  expect(map.get("7510401")).toMatchObject({ n: 12, ppm2: 9000 });
  expect(map.get("7510402")).toMatchObject({ n: 3, ppm2: null });
  expect(marketStats(sales, all, "7510401").n).toBe(12);
});

test("143 000 ventes filtrées en moins de 100 ms", () => {
  const sales = load(Array.from({ length: 143_000 }, (_, i) => ({ month: i % 60, ppm2: 5000 + (i * 7919) % 9000 })));
  marketStats(sales, all);
  const start = performance.now();
  marketStats(sales, { ...all, from: 0 });
  byQuartier(sales, all);
  expect(performance.now() - start).toBeLessThan(100);
});

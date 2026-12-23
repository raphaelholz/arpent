import type { Quartiers, SalesFile } from "./types";

/** Deux quartiers carrés voisins, et des ventes inventées. */
export const QUARTIERS: Quartiers = {
  type: "FeatureCollection",
  features: [["7510401", 2.35], ["7510402", 2.36]].map(([code, x]) => ({
    type: "Feature",
    properties: { code: code as string, name: `Quartier ${code}`, arr: 4, ppm2: null, n: 0, change1y: null },
    geometry: {
      type: "Polygon",
      coordinates: [[[+x, 48.85], [+x + 0.01, 48.85], [+x + 0.01, 48.86], [+x, 48.86], [+x, 48.85]]],
    },
  })),
};

export type FakeSale = { month?: number; ppm2?: number; surface?: number; rooms?: number; lon?: number; lat?: number };

export function salesFile(rows: FakeSale[]): SalesFile {
  const full = rows.map(r => ({ month: 50, ppm2: 10_000, surface: 40, rooms: 2, lon: 2.3552, lat: 48.855, ...r }));
  return {
    lon: full.map(r => r.lon), lat: full.map(r => r.lat), month: full.map(r => r.month),
    surface: full.map(r => r.surface), rooms: full.map(r => r.rooms), price: full.map(r => r.ppm2 * r.surface),
    street: full.map(() => 0), streets: ["Rue de Rivoli"],
  };
}

export const times = <T>(n: number, value: T): T[] => Array.from({ length: n }, () => value);

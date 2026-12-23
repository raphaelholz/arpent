import { metres } from "./geo";

/** Ligne de buildings/<quartier>.json : lon, lat, année, DPE (1 = A), hauteur, niveaux. */
export type BuildingRow = [number, number, number | null, number | null, number | null, number | null];
export interface Building { year: number | null; dpe: number | null; height: number | null; levels: number | null }

const REACH = 25;

export function findBuilding(lon: number, lat: number, list: BuildingRow[]): Building | null {
  let best: BuildingRow | null = null, reach = REACH;
  for (const row of list) {
    const distance = metres(lon, lat, row[0], row[1]);
    if (distance <= reach) [best, reach] = [row, distance];
  }
  return best && { year: best[2], dpe: best[3], height: best[4], levels: best[5] };
}

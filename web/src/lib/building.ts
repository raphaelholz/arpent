import { metres } from "./geo";

/** Ligne de buildings/<quartier>.json : lon, lat, année, DPE (1 = A), hauteur, niveaux. */
export type BuildingRow = [number, number, number | null, number | null, number | null, number | null];
export interface Building { year: number | null; dpe: number | null; height: number | null; levels: number | null }

const REACH = 25;
/** Aucune des 190 012 ventes de Paris n'est à plus de 80 m d'un immeuble d'habitation ; la Seine et les parcs, si. */
const BUILT_REACH = 80;

export const isBuilt = (lon: number, lat: number, list: BuildingRow[]) =>
  list.some(row => metres(lon, lat, row[0], row[1]) <= BUILT_REACH);

/** Quartiers à moins de 80 m du point : l'immeuble le plus proche peut être de l'autre côté de la limite. */
export function zonesAround(lon: number, lat: number, zoneOf: (lon: number, lat: number) => number): number[] {
  const zones = new Set([zoneOf(lon, lat)]);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    zones.add(zoneOf(lon + (BUILT_REACH * Math.cos(angle)) / 73_000, lat + (BUILT_REACH * Math.sin(angle)) / 111_200));
  }
  zones.delete(-1);
  return [...zones].sort((a, b) => a - b);
}

export function findBuilding(lon: number, lat: number, list: BuildingRow[]): Building | null {
  let best: BuildingRow | null = null, reach = REACH;
  for (const row of list) {
    const distance = metres(lon, lat, row[0], row[1]);
    if (distance <= reach) [best, reach] = [row, distance];
  }
  return best && { year: best[2], dpe: best[3], height: best[4], levels: best[5] };
}

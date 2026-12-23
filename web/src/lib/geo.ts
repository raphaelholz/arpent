import type { Position } from "geojson";
import type { Quartiers } from "./types";

/** Grille des positions publiées, identique à pipeline/arpent/clean.py et features.py. */
export const LON_STEP = 0.0004;
export const LAT_STEP = 0.0003;
export const X_STEP = 29.2;
export const Y_STEP = 33.36;

/** Arrondi au pair, comme numpy. */
export function rint(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}
export const cellX = (lon: number) => rint(lon / LON_STEP);
export const cellY = (lat: number) => rint(lat / LAT_STEP);
export const cellLon = (cx: number) => +(cx * LON_STEP).toFixed(4);
export const cellLat = (cy: number) => +(cy * LAT_STEP).toFixed(4);

/** Mètres en projection plane, valable à l'échelle de Paris. */
export function metres(aLon: number, aLat: number, bLon: number, bLat: number): number {
  return Math.hypot((aLon - bLon) * 73_000, (aLat - bLat) * 111_200);
}

function inRing([x, y]: Position, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Renvoie une fonction qui donne l'indice du quartier d'un point, ou -1 hors de Paris. */
export function quartierFinder(quartiers: Quartiers): (lon: number, lat: number) => number {
  const zones = quartiers.features.map(({ geometry }) => {
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    const xs = polygons.flat(2).map(p => p[0]), ys = polygons.flat(2).map(p => p[1]);
    return { polygons, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
  return (lon, lat) => zones.findIndex(({ polygons, box }) =>
    lon >= box[0] && lon <= box[2] && lat >= box[1] && lat <= box[3] &&
    polygons.some(([outer, ...holes]) => inRing([lon, lat], outer) && !holes.some(h => inRing([lon, lat], h))));
}

import type { FeatureCollection, Point } from "geojson";
import type { LayerSpecification, Map, StyleSpecification } from "maplibre-gl";
import { cellLat, cellLon, cellX, cellY } from "../lib/geo";
import { matches, type Filters } from "../lib/market";
import type { Sales } from "../lib/types";

export const RAMP = ["#dcebdd", "#b1d4b9", "#7fb897", "#4b9774", "#1e7355", "#063f2f"];
export const BREAKS = [8500, 9500, 10500, 12000, 14000];
export const SALES_ZOOM = 15;
export const PARIS: [[number, number], [number, number]] = [[2.2515, 48.8156], [2.422, 48.9022]];

const WATER = "#c9dbe0";
const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const color = ["step", ["get", "ppm2"], RAMP[0], ...BREAKS.flatMap((b, i) => [b, RAMP[i + 1]])] as unknown as string;
const known = ["!=", ["get", "ppm2"], null] as unknown as boolean;

const ZONES_OPACITY = ["interpolate", ["linear"], ["zoom"], SALES_ZOOM - 0.5, 0.86, SALES_ZOOM + 0.5, 0.12] as unknown as number;

/** Ventes en points à toutes les échelles, ou quartiers colorés qui laissent place aux points de près. */
export function showPoints(map: Map, points: boolean) {
  map.setLayerZoomRange("sales", points ? 0 : SALES_ZOOM, 24);
  map.setPaintProperty("zones", "fill-opacity", points ? 0 : ZONES_OPACITY);
  map.setPaintProperty("zones-empty", "fill-opacity", points ? 0 : 1);
  map.setPaintProperty("edges", "line-color", points ? "#9fb0a7" : "#fff");
}

/** Style autonome : les quartiers s'affichent même si le fond de carte ne répond pas. */
export const OWN_STYLE: StyleSpecification = {
  version: 8,
  transition: { duration: 0, delay: 0 },
  sources: {
    zones: { type: "geojson", data: EMPTY }, sales: { type: "geojson", data: EMPTY }, comparables: { type: "geojson", data: EMPTY },
  },
  layers: [
    { id: "paper", type: "background", paint: { "background-color": "#eef2f0" } },
    {
      id: "zones", type: "fill", source: "zones", filter: known,
      paint: { "fill-color": color, "fill-opacity": ZONES_OPACITY },
    },
    { id: "edges", type: "line", source: "zones", paint: { "line-color": "#fff", "line-width": 1.4 } },
    { id: "chosen", type: "line", source: "zones", filter: ["==", ["get", "code"], ""], paint: { "line-color": "#12231c", "line-width": 3 } },
    {
      id: "sales", type: "circle", source: "sales", minzoom: SALES_ZOOM,
      paint: {
        "circle-color": color, "circle-stroke-color": "#12231c",
        // De loin, 30 000 contours noirs cacheraient les couleurs.
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 11, 0.15, SALES_ZOOM, 1.2],
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 1.7, 13, 3, SALES_ZOOM, ["interpolate", ["linear"], ["sqrt", ["get", "n"]], 1, 5, 6, 13]],
      },
    },
    {
      id: "comparables", type: "circle", source: "comparables",
      paint: { "circle-radius": 6, "circle-color": "#12231c", "circle-stroke-color": "#fff", "circle-stroke-width": 2 },
    },
  ],
};

/** Hachures : une donnée absente ne doit pas passer pour un prix bas. */
export function addHatching(map: Map) {
  const size = 12, data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
    data.set((x + y) % size < 2 ? [82, 99, 91, 255] : [255, 255, 255, 235], (y * size + x) * 4);
  map.addImage("hatching", { width: size, height: size, data }, { pixelRatio: 2 });
  map.addLayer({
    id: "zones-empty", type: "fill", source: "zones", filter: ["==", ["get", "ppm2"], null], paint: { "fill-pattern": "hatching" },
  }, "edges");
}

const KEPT_LABELS = /^label_town/;
const DROPPED = /^(label_|boundary|airport|highway-shield|road_shield)/;

/** Glisse le fond OpenStreetMap sous les quartiers, et les noms au-dessus. */
export async function addBackdrop(map: Map, signal: AbortSignal) {
  const response = await fetch("https://tiles.openfreemap.org/styles/positron", { signal });
  if (!response.ok) return;
  const style: StyleSpecification = await response.json();
  if (signal.aborted) return;
  if (style.glyphs) map.setGlyphs(style.glyphs);
  if (typeof style.sprite === "string") map.setSprite(style.sprite);
  for (const [id, source] of Object.entries(style.sources)) map.addSource(id, source);
  for (const layer of style.layers) {
    if (layer.type === "background" || (DROPPED.test(layer.id) && !KEPT_LABELS.test(layer.id))) continue;
    const own = { ...layer } as LayerSpecification;
    if (own.id === "water") own.paint = { "fill-color": WATER };
    if (own.id === "park" || own.id === "landcover_wood") own.paint = { "fill-color": "#e0e9e2" };
    map.addLayer(own, own.type === "symbol" ? "sales" : "zones");
  }
  // La Seine reste visible par-dessus les aplats.
  map.addLayer({ id: "seine", type: "fill", source: "openmaptiles", "source-layer": "water", paint: { "fill-color": WATER } }, "edges");
}

export interface Spot { n: number; ppm2: number; street: string; price: number; surface: number; month: number }

/** Ventes de la zone visible, regroupées par position publiée ; on garde la plus récente pour l'infobulle. */
export function salesInView(sales: Sales, filters: Filters, [[west, south], [east, north]]: number[][] = PARIS): FeatureCollection<Point, Spot> {
  const x0 = cellX(west), x1 = cellX(east), y0 = cellY(south), y1 = cellY(north);
  const spots = new globalThis.Map<number, { last: number; ppm2: number[] }>();
  for (let i = 0; i < sales.size; i++) {
    const cx = sales.cx[i], cy = sales.cy[i];
    if (cx < x0 || cx > x1 || cy < y0 || cy > y1 || sales.month[i] < filters.from || sales.month[i] > filters.to) continue;
    if (!matches(sales, i, filters)) continue;
    const key = cx * 1_000_000 + cy, spot = spots.get(key);
    if (!spot) spots.set(key, { last: i, ppm2: [sales.ppm2[i]] });
    else {
      spot.ppm2.push(sales.ppm2[i]);
      if (sales.month[i] > sales.month[spot.last]) spot.last = i;
    }
  }
  return {
    type: "FeatureCollection",
    features: [...spots.values()].map(({ last, ppm2 }) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [cellLon(sales.cx[last]), cellLat(sales.cy[last])] },
      properties: {
        n: ppm2.length, ppm2: ppm2.sort((a, b) => a - b)[ppm2.length >> 1], street: sales.streets[sales.street[last]],
        price: sales.price[last], surface: sales.surface[last], month: sales.month[last],
      },
    })),
  };
}

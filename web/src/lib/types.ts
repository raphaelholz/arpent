import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";

export type GroupName = "emplacement" | "taille" | "immeuble" | "etage" | "periode";

export interface Metrics {
  median_ape: number; within10: number; within20: number; coverage: number;
  baseline_median_ape: number; n_test: number; test_from: string; test_to: string;
}

export interface Meta {
  release: string; lastSale: string; lastMonth: number; checkedAt: string; nSales: number;
  /** Part des ventes dont l'étage a été retrouvé. */
  floorShare: number;
  metrics: Metrics; margin: number; index: (number | null)[];
  features: string[]; groups: Record<GroupName, string[]>; reference: Record<string, number | null>;
}

export interface QuartierProps { code: string; name: string; arr: number; ppm2: number | null; n: number; change1y: number | null }
export type Quartiers = FeatureCollection<Polygon | MultiPolygon, QuartierProps>;

/** Fichier publié, en colonnes. */
export interface SalesFile {
  lon: number[]; lat: number[]; month: number[]; surface: number[]; rooms: number[]; price: number[];
  street: number[]; streets: string[];
}

/** Ventes prêtes à l'emploi : cellule de grille, prix au m² et quartier déjà calculés. */
export interface Sales {
  /** Premier mois où une vente est connue. */
  first: number;
  size: number; month: Uint8Array; surface: Float64Array; rooms: Uint8Array; price: Float64Array; ppm2: Float64Array;
  cx: Int32Array; cy: Int32Array; quartier: Int16Array; codes: string[]; street: Uint16Array; streets: string[];
}

export interface Tree { f: number[]; t: number[]; l: number[]; r: number[]; d: number[]; v: number[] }
export interface Model { mid: Tree[]; low: Tree[]; high: Tree[] }
export interface Station { name: string; lon: number; lat: number }

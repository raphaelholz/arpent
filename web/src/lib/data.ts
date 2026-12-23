import type { BuildingRow } from "./building";
import { prepareSales } from "./market";
import type { Meta, Model, Quartiers, Sales, SalesFile, Station } from "./types";

/** Chaque fichier n'est demandé qu'une fois ; un échec n'est pas retenu, on peut donc réessayer. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => (pending ??= load().catch(error => {
    pending = null;
    throw error;
  }));
}

async function read<T>(file: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
  if (!response.ok) throw new Error(`${file} : ${response.status}`);
  return response.json();
}

export interface Core { meta: Meta; quartiers: Quartiers }

export const loadCore = once(async (): Promise<Core> => {
  const [meta, quartiers] = await Promise.all([read<Meta>("meta.json"), read<Quartiers>("quartiers.geojson")]);
  return { meta, quartiers };
});

export const loadSales = once(async (): Promise<Sales> => {
  const [{ quartiers }, file] = await Promise.all([loadCore(), read<SalesFile>("sales.json")]);
  return prepareSales(file, quartiers);
});

export const loadModel = once(async (): Promise<{ model: Model; stations: Station[] }> => {
  const [model, stations] = await Promise.all([read<Model>("model.json"), read<Station[]>("stations.json")]);
  return { model, stations };
});

export const loadBuildings = (quartier: string) => read<BuildingRow[]>(`buildings/${quartier}.json`);

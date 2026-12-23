import { useEffect, useState } from "react";
import { findBuilding, isBuilt, zonesAround, type Building } from "../lib/building";
import { loadBuildings } from "../lib/data";
import type { Quartiers } from "../lib/types";

export interface Site { building: Building | null; built: boolean }

/** L'immeuble du bien placé, ou `null` pendant la recherche. `onFound` n'est appelé qu'une fois par lieu. */
export function useBuilding(
  place: { lon: number; lat: number } | null, quartiers: Quartiers,
  zoneOf: (lon: number, lat: number) => number, onFound: (b: Building | null) => void,
): Site | null {
  const [found, setFound] = useState<{ key: string; site: Site } | null>(null);
  const lon = place?.lon, lat = place?.lat, key = `${lon},${lat}`;
  useEffect(() => {
    if (lon === undefined || lat === undefined) return;
    let live = true;
    const codes = zonesAround(lon, lat, zoneOf).map(i => quartiers.features[i].properties.code);
    Promise.allSettled(codes.map(loadBuildings)).then(answers => {
      if (!live) return;
      const rows = answers.flatMap(a => (a.status === "fulfilled" ? a.value : []));
      const building = findBuilding(lon, lat, rows);
      // Un fichier manquant n'est pas la preuve que l'endroit est vide.
      const unsure = answers.some(a => a.status === "rejected");
      setFound({ key, site: { building, built: unsure || isBuilt(lon, lat, rows) } });
      onFound(building);
    });
    return () => { live = false; };
  }, [key, lon, lat, quartiers, zoneOf, onFound]);
  return found?.key === key ? found.site : null;
}

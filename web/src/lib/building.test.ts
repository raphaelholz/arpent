import { expect, test } from "vitest";
import { findBuilding, isBuilt, zonesAround, type BuildingRow } from "./building";

const at = (north: number, year: number): BuildingRow => [2.34, 48.88 + north / 111_200, year, 4, 18, 6];

test("immeuble à 24 m trouvé, à 26 m ignoré", () => {
  expect(findBuilding(2.34, 48.88, [at(24, 1900)])).toMatchObject({ year: 1900, dpe: 4, height: 18, levels: 6 });
  expect(findBuilding(2.34, 48.88, [at(26, 1900)])).toBeNull();
});
test("le plus proche l'emporte", () => expect(findBuilding(2.34, 48.88, [at(20, 1900), at(5, 1975)])?.year).toBe(1975));
test("sans immeuble à moins de 80 m, l'endroit n'est pas habité", () => {
  expect(isBuilt(2.34, 48.88, [at(79, 1900)])).toBe(true);
  expect(isBuilt(2.34, 48.88, [at(81, 1900)])).toBe(false);
  expect(isBuilt(2.34, 48.88, [])).toBe(false);
});
test("près d'une limite, les immeubles du quartier voisin comptent", () => {
  const zoneOf = (lon: number) => (lon < 2.33 ? -1 : lon < 2.34 ? 0 : 1);
  expect(zonesAround(2.3399, 48.88, zoneOf)).toEqual([0, 1]);
  expect(zonesAround(2.335, 48.88, zoneOf)).toEqual([0]);
  expect(zonesAround(2.3301, 48.88, zoneOf)).toEqual([0]);
});

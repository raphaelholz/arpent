import { expect, test } from "vitest";
import { findBuilding, type BuildingRow } from "./building";

const at = (north: number, year: number): BuildingRow => [2.34, 48.88 + north / 111_200, year, 4, 18, 6];

test("immeuble à 24 m trouvé, à 26 m ignoré", () => {
  expect(findBuilding(2.34, 48.88, [at(24, 1900)])).toMatchObject({ year: 1900, dpe: 4, height: 18, levels: 6 });
  expect(findBuilding(2.34, 48.88, [at(26, 1900)])).toBeNull();
});
test("le plus proche l'emporte", () => expect(findBuilding(2.34, 48.88, [at(20, 1900), at(5, 1975)])?.year).toBe(1975));

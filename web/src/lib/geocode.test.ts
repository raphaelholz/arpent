import { afterEach, expect, test, vi } from "vitest";
import { addressAt, searchAddress } from "./geocode";

const feature = (label: string, citycode: string) => ({
  geometry: { coordinates: [2.36, 48.855] }, properties: { label, citycode },
});
const answer = (features: unknown[], ok = true) =>
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json: async () => ({ features }) })));
const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

test("ne garde que Paris", async () => {
  answer([feature("Rue de Rivoli 75004 Paris", "75104"), feature("Rue de Rivoli 93100 Montreuil", "93048")]);
  expect(await searchAddress("rue de rivoli", signal)).toEqual([
    { label: "Rue de Rivoli 75004 Paris", citycode: "75104", lon: 2.36, lat: 48.855 },
  ]);
});
test("service en panne", async () => {
  answer([], false);
  expect(await searchAddress("rue de rivoli", signal)).toEqual({ unavailable: true });
});
test("réseau coupé", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("réseau"); }));
  expect(await searchAddress("rue de rivoli", signal)).toEqual({ unavailable: true });
});
test("moins de 3 lettres : aucune requête", async () => {
  answer([]);
  expect(await searchAddress("ru", signal)).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});
test("adresse d'un point, ou rien si le service échoue", async () => {
  answer([feature("8 Rue des Martyrs 75009 Paris", "75109")]);
  expect(await addressAt(2.34, 48.879)).toBe("8 Rue des Martyrs 75009 Paris");
  answer([], false);
  expect(await addressAt(2.34, 48.879)).toBeNull();
});

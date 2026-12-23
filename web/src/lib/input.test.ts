import { expect, test } from "vitest";
import { parseSurface, parseRooms, validate } from "./input";

test("virgule décimale", () => expect(parseSurface("42,5")).toBe(42.5));
test("unité et espaces tolérés", () => expect(parseSurface(" 42.5 m² ")).toBe(42.5));
test.each(["", "abc", "8,9", "301", "-20", "4 2 abc"])("surface refusée : « %s »", text =>
  expect(validate(parseSurface(text), 2).surface).toBeDefined());
test.each(["9", "300"])("bornes acceptées : %s", text => expect(validate(parseSurface(text), 1)).toEqual({}));
test("12 m² et 6 pièces refusés", () => expect(validate(12, 6).rooms).toBeDefined());
test.each(["", "0", "2,5", "13"])("pièces refusées : « %s »", text =>
  expect(validate(200, parseRooms(text)).rooms).toBeDefined());

import { expect, test } from "vitest";
import { change, euros, longDate, monthName, ordinal, thousands } from "./format";

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
test("prix", () => expect(plain(euros(9833.3))).toBe("9 833 €"));
test("prix arrondi au millier", () => expect(plain(thousands(468_205))).toBe("468 000 €"));
test("évolution signée", () => {
  expect(plain(change(0.0176))).toBe("+ 1,8 %");
  expect(plain(change(-0.021))).toBe("− 2,1 %");
  expect(plain(change(0.0001))).toBe("0 %");
});
test("mois 0 = juillet 2021", () => { expect(monthName(0)).toBe("juillet 2021"); expect(monthName(59)).toBe("juin 2026"); });
test("date et arrondissement", () => {
  expect(longDate("2026-06-30")).toBe("30 juin 2026");
  expect([ordinal(1), ordinal(9)]).toEqual(["1er", "9e"]);
});

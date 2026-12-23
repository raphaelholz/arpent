import { test as base, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Meta } from "../src/lib/types";

export const meta: Meta = JSON.parse(readFileSync("public/data/meta.json", "utf-8"));
export const plain = (s: string | null) => (s ?? "").replace(/[\u00a0\u202f]/g, " ");
export const MARTYRS = { label: "27 Rue des Martyrs 75009 Paris", citycode: "75109", lon: 2.33985, lat: 48.87905 };

const reply = (a: typeof MARTYRS) => ({
  json: { features: [{ geometry: { coordinates: [a.lon, a.lat] }, properties: { label: a.label, citycode: a.citycode } }] },
});

/** Sans réseau extérieur : fond de carte coupé, service d'adresses simulé. */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route(/openfreemap/, r => r.abort());
    await page.route(/geocodage/, r => r.fulfill(reply(MARTYRS)));
    await use(page);
    if (errors.length) throw new Error(`Erreurs dans la page : ${errors.join(" | ")}`);
  },
});
export { expect } from "@playwright/test";

export async function chooseMartyrs(page: Page) {
  const box = page.getByRole("combobox", { name: "Chercher une adresse à Paris" });
  await box.fill("27 rue des martyrs");
  await page.getByRole("option", { name: MARTYRS.label }).click();
}

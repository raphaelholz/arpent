import type { Page } from "@playwright/test";
import { chooseMartyrs, expect, test } from "./helpers";

/** Survole le centre de la carte et rend les textes des infobulles. */
async function sweep(page: Page) {
  // Sur téléphone, toucher un filtre a fait défiler la carte hors de l'écran.
  await page.evaluate(() => scrollTo(0, 0));
  const stage = (await page.getByRole("region", { name: "Carte des prix" }).boundingBox())!;
  const seen: string[] = [];
  for (let i = 0; i < 16; i++) {
    await page.mouse.move(stage.x + stage.width * (0.42 + i * 0.012), stage.y + stage.height * 0.46);
    await page.waitForTimeout(50);
    const tip = page.locator(".tip");
    if (await tip.count()) seen.push(await tip.innerText({ timeout: 300 }).catch(() => ""));
  }
  return seen.filter(Boolean);
}
const oneSale = /m², \p{L}+ 20\d\d/u;
const display = (page: Page) => page.getByRole("group", { name: "Affichage de la carte" });

test("les ventes s'affichent en points sur Paris entier, puis on revient aux quartiers", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("count")).toHaveText(/\d/);
  await expect(display(page).getByRole("button", { name: "Quartiers" })).toHaveAttribute("aria-pressed", "true");

  await display(page).getByRole("button", { name: "Ventes" }).click();
  await expect(page.locator(".legend")).toContainText("Prix au m² des ventes");
  await expect.poll(async () => (await sweep(page)).filter(t => oneSale.test(t)).length).toBeGreaterThan(3);

  await display(page).getByRole("button", { name: "Quartiers" }).click();
  await expect(page.locator(".legend")).toContainText("Prix médian au m²");
  await expect.poll(async () => { const t = await sweep(page); return t.length > 3 && t.every(x => !oneSale.test(x)); }).toBe(true);
});

test("les points suivent les filtres", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("count")).toHaveText(/\d/);
  await display(page).getByRole("button", { name: "Ventes" }).click();
  await page.getByRole("button", { name: "5 et +" }).click();
  // Un cinq-pièces de moins de 40 m² n'existe pratiquement pas : tous les petits biens doivent avoir disparu.
  await expect.poll(async () => {
    const areas = (await sweep(page)).map(t => /([\d,]+) m²,/.exec(t)?.[1]).filter(Boolean).map(a => parseFloat(a!.replace(",", ".")));
    return areas.length > 0 && areas.every(a => a > 40);
  }).toBe(true);
});

test("le choix des points tient d'une rubrique à l'autre, jusqu'au bien placé", async ({ page }) => {
  await page.goto("/");
  await display(page).getByRole("button", { name: "Ventes" }).click();
  await page.getByRole("link", { name: "Estimer un bien" }).click();
  await expect(display(page).getByRole("button", { name: "Ventes" })).toHaveAttribute("aria-pressed", "true");
  await chooseMartyrs(page);
  await expect(display(page)).toHaveCount(0);
});

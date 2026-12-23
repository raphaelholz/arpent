import type { Page } from "@playwright/test";
import { chooseMartyrs, expect, meta, test } from "./helpers";
import { monthName } from "../src/lib/format";

async function priced(page: Page) {
  await page.goto("/#estimer");
  await chooseMartyrs(page);
  await expect(page.getByLabel("Immeuble construit en")).not.toHaveValue("");
  await page.getByLabel("Surface en m²").fill("42,5");
  await page.getByLabel("Pièces").fill("2");
  await expect(page.getByTestId("estimate")).toBeVisible();
}

test("pas de prix au milieu de la Seine", async ({ page }) => {
  await page.route(/geocodage/, r => r.fulfill({ json: { features: [{
    geometry: { coordinates: [2.3185, 48.864] }, properties: { label: "Pont de la Concorde 75008 Paris", citycode: "75108" },
  }] } }));
  await page.goto("/#estimer");
  await page.getByRole("combobox").fill("pont de la concorde");
  await page.getByRole("option").first().click();
  await page.getByLabel("Surface en m²").fill("45");
  await page.getByLabel("Pièces").fill("2");
  await expect(page.getByText("Aucun immeuble d'habitation à cet endroit. Placez le repère sur un immeuble.")).toBeVisible();
  await expect(page.getByTestId("estimate")).toHaveCount(0);
});

test("l'année et le DPE corrigés survivent à un passage par Méthode", async ({ page }) => {
  await priced(page);
  await page.getByLabel("Immeuble construit en").fill("1975");
  await page.getByLabel("DPE").selectOption("7");
  await page.getByRole("link", { name: "Voir la méthode" }).click();
  await page.getByRole("link", { name: "Estimer un bien" }).click();
  await expect(page.getByTestId("estimate")).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.getByLabel("Immeuble construit en")).toHaveValue("1975");
  await expect(page.getByLabel("DPE")).toHaveValue("7");
});

test("repère glissé hors de Paris : il revient à sa place", async ({ page, isMobile }) => {
  test.skip(isMobile, "glisser à la souris : ordinateur seulement");
  await priced(page);
  await page.waitForTimeout(500);
  for (let i = 0; i < 6; i++) { await page.getByRole("button", { name: "Dézoomer" }).click(); await page.waitForTimeout(350); }
  const marker = page.locator(".marker"), start = (await marker.boundingBox())!;
  const stage = (await page.getByRole("region", { name: "Carte des prix" }).boundingBox())!;
  await page.mouse.move(start.x + 10, start.y + 10);
  await page.mouse.down();
  await page.mouse.move(stage.x + 300, stage.y + 300, { steps: 5 });
  await page.mouse.move(stage.x + 15, stage.y + 200, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByText(/Ce point est hors de Paris/)).toBeVisible();
  const end = (await marker.boundingBox())!;
  expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeLessThan(3);
});

test("champ vidé après un prix : on dit ce qui manque", async ({ page }) => {
  await priced(page);
  await page.getByLabel("Surface en m²").fill("");
  await page.getByLabel("Surface en m²").blur();
  await expect(page.getByText("Indiquez la surface en m², par exemple 42,5.")).toBeVisible();
});

test("prix demandé illisible : on l'explique", async ({ page }) => {
  await priced(page);
  await page.getByLabel(/Prix demandé/).fill("480k");
  await page.getByLabel(/Prix demandé/).blur();
  await expect(page.getByText("Indiquez un montant en euros, par exemple 480 000.")).toBeVisible();
});

test("le prix est annoncé aux lecteurs d'écran", async ({ page }) => {
  await priced(page);
  await expect(page.getByRole("status").filter({ hasText: /Prix estimé : / })).toHaveCount(1);
});

test("la courbe annonce le vrai premier mois", async ({ page }) => {
  await page.route(/data\/sales\.json/, async route => {
    const file = await (await route.fetch()).json();
    const keep = file.month.flatMap((m: number, i: number) => (m >= 18 ? [i] : []));
    for (const column of ["lon", "lat", "month", "surface", "rooms", "price", "street"]) file[column] = keep.map((i: number) => file[column][i]);
    await route.fulfill({ json: file });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: `Prix au m² depuis ${monthName(18)}` })).toBeVisible();
  expect(meta.lastMonth).toBeGreaterThan(18);
});

test("les infobulles restent entières", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("count")).toHaveText(/\d/);
  await page.waitForTimeout(500);
  const stage = (await page.getByRole("region", { name: "Carte des prix" }).boundingBox())!;
  let seen = 0;
  for (let i = 1; i < 12; i++) {
    await page.mouse.move(stage.x + (stage.width * i) / 12, stage.y + stage.height * 0.45);
    await page.waitForTimeout(60);
    const tip = await page.locator(".tip").boundingBox({ timeout: 300 }).catch(() => null);
    if (!tip) continue;
    seen++;
    expect(tip.x).toBeGreaterThanOrEqual(stage.x);
    expect(tip.x + tip.width).toBeLessThanOrEqual(stage.x + stage.width);
  }
  expect(seen).toBeGreaterThan(3);
});

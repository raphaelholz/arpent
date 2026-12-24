import { expect, plain, test } from "./helpers";
import { chooseMartyrs } from "./helpers";

test("prix, évolution et date des données", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Prix médian d'un appartement à Paris" })).toBeVisible();
  await expect(page.getByTestId("price")).toHaveText(/\d.€/);
  await expect(page.getByRole("contentinfo")).toContainText(/Ventes officielles jusqu'au \d+ \S+ 20\d\d/);
  await expect(page.getByRole("contentinfo")).toContainText("Raphaël Holz");
});

test("tableau des 80 quartiers, triable, et choix d'un quartier", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Voir les 80 quartiers en tableau" }).click();
  const rows = page.getByRole("table").locator("tbody tr");
  await expect(rows).toHaveCount(80);
  const first = await rows.first().textContent();
  await page.getByRole("button", { name: "Prix au m²" }).click();
  expect(await rows.first().textContent()).not.toBe(first);
  await page.getByRole("button", { name: /^Saint-Gervais/ }).click();
  await expect(page.getByRole("heading", { name: "Saint-Gervais, 4e" })).toBeVisible();
  await page.getByRole("button", { name: "Revenir à tout Paris" }).click();
  await expect(page.getByRole("heading", { name: "Prix médian d'un appartement à Paris" })).toBeVisible();
});

test("les filtres changent les chiffres ; sans vente, pas de prix", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("count")).toHaveText(/\d/);
  const count = async () => Number(plain(await page.getByTestId("count").textContent()).replace(/\D/g, ""));
  const all = await count();
  await page.getByRole("button", { name: "moins de 30 m²" }).click();
  await expect.poll(count).toBeLessThan(all);
  await page.getByRole("group", { name: "Pièces" }).getByRole("button", { name: "5 et +" }).click();
  await expect(page.getByTestId("price")).toHaveText("Pas assez de ventes");
  await expect(page.locator("body")).not.toContainText("NaN");
});

test("fond de carte coupé : les quartiers restent colorés", async ({ page }) => {
  await page.goto("/");
  const stage = page.getByRole("region", { name: "Carte des prix" });
  const green = async () => {
    const shot = (await stage.screenshot()).toString("base64");
    return page.evaluate(async data => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const px = context.getImageData(0, 0, image.width, image.height).data;
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i + 1] - px[i] > 25) n++;
      return n / (px.length / 4);
    }, shot);
  };
  await expect.poll(green, { timeout: 10_000 }).toBeGreaterThan(0.1);
});

test("service d'adresses en panne : on invite à cliquer sur la carte", async ({ page }) => {
  await page.route(/geocodage/, r => r.fulfill({ status: 503 }));
  await page.goto("/");
  await page.getByRole("combobox", { name: "Chercher une adresse à Paris" }).fill("rue de rivoli");
  await expect(page.getByText("La recherche d'adresse ne répond pas. Cliquez directement sur la carte.")).toBeVisible();
});

test("adresse choisie : le panneau passe sur son quartier", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("count")).toHaveText(/\d/);
  await chooseMartyrs(page);
  await expect(page.getByRole("heading", { name: "Saint-Georges, 9e" })).toBeVisible();
});

test("aucun défilement horizontal", async ({ page }) => {
  for (const view of ["#marche", "#estimer", "#methode"]) {
    await page.goto(`/${view}`);
    await expect(page.getByTestId("ready")).toBeAttached();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

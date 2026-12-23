import { chooseMartyrs, expect, test } from "./helpers";

test("chaque rubrique s'ouvre en haut", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Voir les 80 quartiers en tableau" }).click();
  await page.getByRole("link", { name: "Méthode" }).click();
  await expect(page.getByRole("heading", { name: "Méthode", exact: true })).toBeInViewport();
});

test("zones tactiles d'au moins 44 px", async ({ page }) => {
  for (const view of ["#marche", "#estimer"]) {
    await page.goto(`/${view}`);
    await expect(page.getByTestId("ready")).toBeAttached();
    if (view === "#estimer") await chooseMartyrs(page);
    const small = await page.locator("button:visible, nav a:visible, input:visible, select:visible").evaluateAll(list => list
      .filter(e => !e.closest(".maplibregl-ctrl-attrib") && e.getBoundingClientRect().height < 43.5).map(e => e.outerHTML.slice(0, 120)));
    expect(small).toEqual([]);
  }
});

test("les sources de la carte ne couvrent pas la légende", async ({ page }) => {
  await page.route(/openfreemap.*positron/, r => r.fulfill({ json: {
    version: 8, layers: [],
    sources: { openmaptiles: { type: "vector", tiles: ["https://tiles.openfreemap.org/{z}/{x}/{y}"], attribution: "OpenFreeMap © OpenMapTiles Data from OpenStreetMap" } },
  } }));
  await page.goto("/");
  await expect(page.locator(".maplibregl-ctrl-attrib")).toContainText("OpenStreetMap");
  const legend = (await page.locator(".legend").boundingBox())!;
  const credit = (await page.locator(".maplibregl-ctrl-attrib").boundingBox())!;
  const apart = credit.y + credit.height <= legend.y || credit.x + credit.width <= legend.x;
  expect(apart).toBe(true);
});

test("à fort zoom, les ventes apparaissent une par une", async ({ page, isMobile }) => {
  test.skip(isMobile, "survol : ordinateur seulement");
  await page.goto("/");
  await expect(page.getByTestId("count")).toHaveText(/\d/);
  await chooseMartyrs(page);
  await page.waitForTimeout(800);
  const box = (await page.getByRole("region", { name: "Carte des prix" }).boundingBox())!;
  const tip = page.locator(".tip");
  let text = "";
  for (let i = 0; i < 400 && !/m², .* 20\d\d/.test(text); i++) {
    await page.mouse.move(box.x + box.width / 2 - 100 + (i % 20) * 10, box.y + box.height / 2 - 100 + Math.floor(i / 20) * 10);
    if (await tip.count()) text = (await tip.textContent({ timeout: 200 }).catch(() => "")) ?? "";
  }
  expect(text).toMatch(/^(Rue|Cité|Place|Avenue|Boulevard|Passage|Impasse|Villa|Square).*€.*m², .* 20\d\d/);
});

import AxeBuilder from "@axe-core/playwright";
import { chooseMartyrs, expect, meta, plain, test } from "./helpers";

const percent = (v: number) => `${(100 * v).toFixed(1).replace(".", ",").replace(",0", "")} %`;

test("les chiffres publiés sont ceux du modèle", async ({ page }) => {
  await page.goto("/#methode");
  const article = page.getByRole("article");
  await expect(article).toBeVisible();
  const text = plain(await article.textContent());
  for (const v of [meta.metrics.median_ape, meta.metrics.baseline_median_ape, meta.metrics.coverage]) expect(text).toContain(percent(v));
  expect(text).toContain(meta.metrics.n_test.toLocaleString("fr-FR").replace(/[\u00a0\u202f]/g, " "));
  expect(text).toContain("Raphaël Holz");
  for (const limit of ["étage", "ascenseur", "état", "vue"]) expect(text).toContain(limit);
});

for (const view of ["marche", "estimer", "methode"]) {
  test(`accessibilité et vocabulaire : ${view}`, async ({ page }) => {
    await page.goto(`/#${view}`);
    await expect(page.getByTestId("ready")).toBeAttached();
    if (view === "estimer") {
      await chooseMartyrs(page);
      await page.getByLabel("Surface en m²").fill("42,5");
      await page.getByLabel("Pièces").fill("2");
      await expect(page.getByTestId("estimate")).toBeVisible();
      await page.waitForTimeout(300);
    }
    const { violations } = await new AxeBuilder({ page }).exclude(".maplibregl-ctrl-attrib").analyze();
    expect(violations.filter(v => ["serious", "critical"].includes(v.impact ?? "")).map(v => [v.id, v.nodes[0].html])).toEqual([]);
    expect((await page.locator("body").innerText()).toLowerCase()).not.toMatch(/temps réel|\blive\b/);
  });
}

test("animations supprimées si le visiteur le demande", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#estimer");
  await chooseMartyrs(page);
  await expect(page.locator(".marker")).toHaveCSS("animation-name", "none");
});

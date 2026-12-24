import { expect, test } from "./helpers";

test("le graphe se filtre par quartier, avec Paris en comparaison", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("count")).toHaveText(/\d/);
  const chart = page.locator(".chart"), choice = page.getByLabel("Quartier", { exact: true });
  await expect(choice.locator("option")).toHaveCount(81);
  await expect(chart.locator("path")).toHaveCount(1);
  const paris = await chart.locator("svg").getAttribute("aria-label");

  await choice.selectOption({ label: "Saint-Georges" });
  await expect(page.getByRole("heading", { name: "Saint-Georges, 9e" })).toBeVisible();
  await expect(chart.locator("path")).toHaveCount(2);
  await expect(chart.locator(".key")).toHaveText(/Saint-Georges.*Tout Paris/);
  expect(await chart.locator("svg").getAttribute("aria-label")).not.toBe(paris);

  await choice.selectOption({ label: "Tout Paris" });
  await expect(chart.locator("path")).toHaveCount(1);
});

test("le graphe montre l'évolution en pourcentage", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("count")).toHaveText(/\d/);
  const chart = page.locator(".chart");
  await expect(chart.locator("svg")).toContainText("€");
  await page.getByRole("group", { name: "Mesure du graphe" }).getByRole("button", { name: "Évolution" }).click();
  await expect(page.getByRole("heading", { name: /^Évolution du prix au m² depuis/ })).toBeVisible();
  await expect(chart.locator("svg")).toContainText("%");
  await expect(chart.locator("svg")).not.toContainText("€");
  await expect(chart.locator("svg")).toHaveAttribute("aria-label", /%/);
  await page.getByLabel("Quartier", { exact: true }).selectOption({ label: "Saint-Georges" });
  await expect(chart.locator("path")).toHaveCount(2);
  await page.getByRole("group", { name: "Mesure du graphe" }).getByRole("button", { name: "Prix" }).click();
  await expect(chart.locator("svg")).toContainText("€");
});

test("quartier et filtres sans vente : ni courbe ni NaN", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Quartier", { exact: true }).selectOption({ index: 1 });
  await page.getByRole("button", { name: "Évolution" }).click();
  await page.getByRole("button", { name: "moins de 30 m²" }).click();
  await page.getByRole("button", { name: "5 et +" }).click();
  await expect(page.getByText("Pas assez de ventes pour tracer une courbe.")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("NaN");
});

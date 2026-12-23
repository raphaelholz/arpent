import { chooseMartyrs, expect, test } from "./helpers";

test("les données sont exclues des moteurs de recherche, pas le site", async ({ request }) => {
  expect((await request.get("/data/sales.json")).headers()["x-robots-tag"]).toBe("noindex");
  expect((await request.get("/")).headers()["x-robots-tag"]).toBeUndefined();
});

test("la politique de sécurité ne bloque rien dont le site a besoin", async ({ page }) => {
  const blocked: string[] = [];
  await page.exposeFunction("report", (what: string) => blocked.push(what));
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", e =>
    (window as unknown as { report: (s: string) => void }).report(`${e.violatedDirective} ${e.blockedURI}`)));
  const response = await page.goto("/#estimer");
  expect(response!.headers()["content-security-policy"]).toContain("default-src 'self'");
  await chooseMartyrs(page);
  await page.getByLabel("Surface en m²").fill("42,5");
  await page.getByLabel("Pièces").fill("2");
  await expect(page.getByTestId("estimate")).toBeVisible();
  expect(blocked).toEqual([]);
});

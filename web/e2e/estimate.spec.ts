import { chooseMartyrs, expect, plain, test } from "./helpers";

const NOTE = "Estimation statistique indicative, pas une expertise.";
const euros = (s: string | null) => Number(plain(s).replace(/[^\d]/g, ""));

test("de l'adresse au prix", async ({ page }) => {
  await page.goto("/#estimer");
  await expect(page.getByRole("heading", { name: "Où se trouve le bien ?" })).toBeVisible();
  await chooseMartyrs(page);
  await expect(page.getByRole("heading", { name: "27 Rue des Martyrs" })).toBeVisible();
  await expect(page.getByLabel("Immeuble construit en")).not.toHaveValue("");
  await page.getByLabel("Surface en m²").fill("42,5");
  await page.getByLabel("Pièces").fill("2");
  const price = page.getByTestId("estimate");
  await expect(price).toHaveText(/000.€/);
  const range = page.getByRole("img", { name: /Fourchette/ });
  await expect(range).toBeVisible();
  for (const group of ["Emplacement", "Taille", "Immeuble", "Période"]) await expect(page.getByText(group, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vendus à côté" })).toBeVisible();
  await expect(page.getByText(NOTE)).toBeVisible();

  await page.getByLabel(/Prix demandé/).fill(String(euros(await price.textContent()) * 3));
  await expect(page.getByTestId("gap")).toContainText("au-dessus de la fourchette");
});

test("saisies impossibles : message sous le champ, pas de prix", async ({ page }) => {
  await page.goto("/#estimer");
  await chooseMartyrs(page);
  await page.getByLabel("Surface en m²").fill("12");
  await page.getByLabel("Pièces").fill("6");
  await page.getByLabel("Pièces").blur();
  await expect(page.getByText("6 pièces, c'est trop pour cette surface.")).toBeVisible();
  await expect(page.getByLabel("Pièces")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByTestId("estimate")).toHaveCount(0);
});

test("champs encore vides : aucun reproche", async ({ page }) => {
  await page.goto("/#estimer");
  await chooseMartyrs(page);
  await expect(page.getByLabel("Surface en m²")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("hors de Paris : un message l'explique", async ({ page }) => {
  await page.goto("/#estimer");
  await expect(page.getByTestId("ready")).toBeAttached();
  const box = (await page.getByRole("region", { name: "Carte des prix" }).boundingBox())!;
  await page.waitForTimeout(500);
  await page.mouse.click(box.x + box.width - 6, box.y + box.height * 0.3);
  await expect(page.getByText("Ce point est hors de Paris. Arpent ne couvre que les 20 arrondissements.")).toBeVisible();
});

test("tout se fait au clavier", async ({ page, isMobile }) => {
  test.skip(isMobile, "clavier : ordinateur seulement");
  await page.goto("/#estimer");
  await page.getByRole("combobox").focus();
  await page.keyboard.type("27 rue des martyrs");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Surface en m²")).toBeFocused();
  await page.keyboard.type("42,5");
  await page.keyboard.press("Tab");
  await page.keyboard.type("2");
  await expect(page.getByTestId("estimate")).toBeVisible();
});

test("l'étage est facultatif et change le prix quand on le donne", async ({ page }) => {
  await page.goto("/#estimer");
  await chooseMartyrs(page);
  await expect(page.getByLabel("Immeuble construit en")).not.toHaveValue("");
  await page.getByLabel("Surface en m²").fill("42,5");
  await page.getByLabel("Pièces").fill("2");
  const price = page.getByTestId("estimate"), floor = page.getByLabel("Étage"), part = page.locator(".parts").getByText("Étage", { exact: true });
  await expect(floor).toHaveValue("");
  await expect(price).toBeVisible();
  await expect(part).toHaveCount(0);
  const blank = await price.textContent();

  await floor.selectOption({ label: "Rez-de-chaussée" });
  await expect(part).toBeVisible();
  const ground = euros(await price.textContent());
  await floor.selectOption({ label: "5e" });
  await expect.poll(async () => euros(await price.textContent())).toBeGreaterThan(ground);
  await floor.selectOption({ label: "Inconnu" });
  await expect(price).toHaveText(blank!);
});

test("changer d'adresse efface l'étage du bien précédent", async ({ page }) => {
  await page.goto("/#estimer");
  await chooseMartyrs(page);
  await page.getByLabel("Étage").selectOption({ label: "5e" });
  await page.getByLabel("Surface en m²").fill("42,5");
  await page.getByRole("button", { name: "Changer" }).click();
  await chooseMartyrs(page);
  await expect(page.getByLabel("Surface en m²")).toHaveValue("42,5");
  await expect(page.getByLabel("Étage")).toHaveValue("");
});

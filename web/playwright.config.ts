import { defineConfig } from "@playwright/test";

const ci = !!process.env.CI;
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: ci,
  expect: { timeout: 10_000 },
  // Chaque navigateur charge la carte et 143 000 ventes : un seul à la fois sur un poste à 8 Go.
  workers: ci ? 2 : 1,
  retries: ci ? 1 : 0,
  use: {
    baseURL: "http://localhost:4173", locale: "fr-FR",
    // Sur ce poste, Edge est déjà installé ; sur GitHub, Chromium dessine la carte sans carte graphique.
    channel: ci ? undefined : "msedge",
    launchOptions: { args: ci ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [] },
  },
  projects: [
    { name: "ordinateur", use: { viewport: { width: 1440, height: 900 } } },
    { name: "telephone", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: "npm run build && npm run preview", url: "http://localhost:4173", reuseExistingServer: false, timeout: 120_000 },
});

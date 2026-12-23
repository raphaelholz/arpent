import { defineConfig } from "@playwright/test";

const channel = process.env.CI ? undefined : "msedge";
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  expect: { timeout: 10_000 },
  workers: process.env.CI ? 2 : 4,
  use: { baseURL: "http://localhost:4173", channel, locale: "fr-FR" },
  projects: [
    { name: "ordinateur", use: { viewport: { width: 1440, height: 900 } } },
    { name: "telephone", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: "npm run build && npm run preview", url: "http://localhost:4173", reuseExistingServer: !process.env.CI, timeout: 120_000 },
});

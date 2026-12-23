import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** Applique public/_headers en local comme le fera l'hébergeur, pour que les tests le vérifient. */
function hostHeaders(): Plugin {
  return {
    name: "arpent-headers",
    configurePreviewServer(server) {
      const rules: { prefix: string; headers: [string, string][] }[] = [];
      for (const line of readFileSync("public/_headers", "utf-8").split(/\r?\n/)) {
        if (line.startsWith("/")) rules.push({ prefix: line.trim().replace("*", ""), headers: [] });
        else if (line.trim()) rules[rules.length - 1].headers.push([line.slice(0, line.indexOf(":")).trim(), line.slice(line.indexOf(":") + 1).trim()]);
      }
      server.middlewares.use((request, response, next) => {
        for (const { prefix, headers } of rules)
          if (request.url?.startsWith(prefix)) for (const [name, value] of headers) response.setHeader(name, value);
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), hostHeaders()],
  worker: { format: "es" },
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ["src/**/*.test.ts"] },
});

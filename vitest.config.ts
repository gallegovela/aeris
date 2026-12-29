import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@aeris/shared": path("./packages/shared/src/index.ts"),
      // Antes que `@aeris/db`: el alias es por prefijo.
      "@aeris/db/private": path("./packages/db/src/private/index.ts"),
      "@aeris/db": path("./packages/db/src/index.ts"),
    },
  },
  test: {
    // `include` explícito para no recoger los `*.spec.ts` de Playwright.
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["{apps,packages,scripts}/**/*.test.ts"],
          exclude: [
            "**/node_modules/**",
            "**/dist/**",
            "**/*.int.test.ts",
            "packages/db/src/client.test.ts",
          ],
          // `migrations.test.ts` lanza drizzle-kit.
          testTimeout: 60000,
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["{apps,packages}/**/*.int.test.ts", "packages/db/src/client.test.ts"],
          exclude: ["**/node_modules/**", "**/dist/**"],
          // Migran esquemas y lanzan procesos contra la base de datos real.
          testTimeout: 90000,
          hookTimeout: 90000,
        },
      },
    ],
  },
});

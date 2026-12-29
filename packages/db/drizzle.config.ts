import { defineConfig } from "drizzle-kit";

// Solo genera migraciones: sin credenciales. Se aplican con `runMigrations`.
export default defineConfig({
  dialect: "postgresql",
  schema: [
    "./src/schema/core.ts",
    "./src/schema/courses.ts",
    "./src/schema/content.ts",
    "./src/schema/practice.ts",
    "./src/schema/achievements.ts",
    "./src/schema/private.ts",
  ],
  out: process.env.DRIZZLE_OUT ?? "./migrations",
});

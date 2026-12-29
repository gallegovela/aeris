import { expect, test } from "@playwright/test";

// Cubre: CA-PLAT-11
test("la portada muestra AERIS y la API está sana", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "AERIS" })).toBeVisible();

  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ status: "ok" });
});

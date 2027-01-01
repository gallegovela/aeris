// Simulacros: generar, responder, entregar, vencer, historial y móvil.
import { randomBytes } from "node:crypto";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { expectNoOverflow, ownIp, signIn } from "./support/access";
import {
  addModule,
  addValmeMember,
  disallowSimulations,
  expireAttempts,
  uniqueEmail,
} from "./support/db";

test.use({ extraHTTPHeaders: ownIp() });

const unique = (name: string) => `${name} ${randomBytes(4).toString("hex")}`;

const published = (name: string, options: { simulationsAllowed?: boolean } = {}) =>
  addModule({
    name,
    courses: ["R2"],
    published: true,
    questions: 3,
    numbered: true,
    simulationsAllowed: true,
    ...options,
  });

async function enterAs(
  page: Page,
  request: APIRequestContext,
  options: Parameters<typeof addValmeMember>[1],
): Promise<void> {
  const email = uniqueEmail("simulacro");
  await addValmeMember(email, options);
  await signIn(page, request, email);
}

const main = (page: Page) => page.getByRole("main");
const map = (page: Page) => page.getByRole("navigation", { name: "Mapa del simulacro" });
const title = (page: Page, position: number) =>
  page.getByRole("heading", { level: 2, name: `Pregunta ${position} de 3`, exact: true });
const generate = (page: Page) => main(page).getByRole("link", { name: "Generar simulacro" });
const option = (page: Page, name: "A. Opción 1" | "B. Opción 2") =>
  page.getByRole("radio", { name });
const saving = (page: Page) => main(page).getByText("Guardando…");

/** Desde la ficha, con el tiempo indicado. */
async function start(page: Page, moduleId: string, minutes = 0): Promise<void> {
  await page.goto(`/modulos/${moduleId}`);
  await generate(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Generar simulacro" })).toBeVisible();
  await expect(main(page).getByText("3 preguntas en el banco")).toBeVisible();
  await page.getByLabel("Tiempo en minutos (0 = sin límite)").fill(String(minutes));
  await page.getByRole("button", { name: "Empezar simulacro" }).click();
  await expect(title(page, 1)).toBeVisible();
}

/** Marca una opción y espera a que el servidor la acepte. */
async function choose(page: Page, name: "A. Opción 1" | "B. Opción 2"): Promise<void> {
  const saved = page.waitForResponse(
    (response) => response.request().method() === "PUT" && response.url().includes("/items/"),
  );
  await option(page, name).click();
  expect((await saved).status()).toBe(204);
  await expect(saving(page)).toHaveCount(0);
  await expect(option(page, name)).toBeChecked();
}

async function submit(page: Page, blanks: number): Promise<void> {
  await page.getByRole("button", { name: "Entregar simulacro" }).click();
  await expect(main(page).getByText(`Has dejado ${blanks} en blanco. ¿Entregar?`)).toBeVisible();
  await page.getByRole("button", { name: "Sí, entregar" }).click();
  await expect(main(page).getByText(/^Nota:/)).toBeVisible();
}

const history = (page: Page) =>
  page.getByRole("list", { name: "Historial de simulacros" }).getByRole("listitem");

// Cubre: CA-PRA-05
test("generar y entregar: la solución aparece solo al entregar", async ({ page, request }) => {
  const id = await published(unique("Generar"));
  await enterAs(page, request, { resident: "R2" });
  await start(page, id);

  await expect(main(page).getByText("Comentario ficticio.")).toHaveCount(0);
  await choose(page, "A. Opción 1");
  await expect(
    map(page).getByRole("button", { name: "Pregunta 1: contestada" }),
  ).toHaveAttribute("aria-current", "step");
  await page.getByRole("button", { name: "Siguiente" }).click();
  await choose(page, "B. Opción 2");
  await expect(main(page).getByText("Comentario ficticio.")).toHaveCount(0);
  await expect(main(page).getByText("Correcta", { exact: true })).toHaveCount(0);

  await submit(page, 1);
  await expect(main(page).getByText("Nota: 3,3")).toBeVisible();
  await expect(main(page).getByText("1 aciertos de 3")).toBeVisible();
  await expect(main(page).getByText("Entregado", { exact: true })).toBeVisible();
  await expect(main(page).getByText("Comentario ficticio.")).toHaveCount(3);
  await expect(main(page).getByText("Tu respuesta")).toHaveCount(2);
  await expect(main(page).getByText("En blanco", { exact: true })).toHaveCount(1);
});

// Cubre: CA-PRA-27, CA-PRA-29
test("historial: continúa el abierto, revisa el entregado y sobrevive al módulo sin simulacros", async ({
  page,
  request,
}) => {
  const name = unique("Historial");
  const id = await published(name);
  await enterAs(page, request, { resident: "R2" });
  await start(page, id);
  await choose(page, "A. Opción 1");
  await submit(page, 2);
  await start(page, id);
  await choose(page, "B. Opción 2");

  await page.reload();
  await page.getByRole("link", { name: "Simulacros", exact: true }).first().click();
  await expect(history(page)).toHaveCount(2);
  await expect(history(page).first()).toContainText("Abierto");
  await expect(history(page).first()).toContainText("1 de 3 contestadas");
  await expect(history(page).last()).toContainText("Entregado");
  await expect(history(page).last()).toContainText("Nota: 3,3");

  await page.getByRole("link", { name: `Continuar simulacro de ${name}` }).click();
  await expect(title(page, 2)).toBeVisible();
  await page.getByRole("button", { name: "Anterior" }).click();
  await expect(option(page, "B. Opción 2")).toBeChecked();

  await disallowSimulations(id);
  await page.goto(`/modulos/${id}`);
  await expect(main(page).getByRole("link", { name: "Continuar con el estudio" })).toBeVisible();
  await expect(generate(page)).toHaveCount(0);
  await page.goto("/simulacros");
  await expect(history(page)).toHaveCount(2);
  await page.getByRole("link", { name: `Revisar simulacro de ${name}` }).click();
  await expect(main(page).getByText("Nota: 3,3")).toBeVisible();
  await page.goto(`/modulos/${id}/simulacro`);
  await expect(main(page).getByRole("alert")).toHaveText("Este módulo no admite simulacros.");
});

// Cubre: CA-PRA-06
test("vencido: al volver está corregido con lo guardado", async ({ page, request }) => {
  const id = await published(unique("Vencido"));
  await enterAs(page, request, { resident: "R2" });
  await start(page, id, 10);
  await choose(page, "A. Opción 1");

  await expireAttempts(id);
  await page.reload();
  await expect(main(page).getByText("Vencido: corregido con lo guardado")).toBeVisible();
  await expect(main(page).getByText("Nota: 3,3")).toBeVisible();
});

// Cubre: CA-PRA-05
test("cuenta atrás: responder no devuelve el tiempo gastado", async ({ page, request }) => {
  const id = await published(unique("Cuenta atrás"));
  await enterAs(page, request, { resident: "R2" });
  await start(page, id, 5);

  const remaining = async () => {
    const text = await main(page)
      .getByText(/^Tiempo restante:/)
      .innerText();
    const [minutes = 0, seconds = 0] = text.replace(/^Tiempo restante: /, "").split(":").map(Number);
    return minutes * 60 + seconds;
  };
  const before = await remaining();
  // Deja correr el reloj: es justo lo que se comprueba.
  await page.waitForTimeout(3000);
  await choose(page, "A. Opción 1");
  expect(await remaining()).toBeLessThan(before);
});

// Cubre: CA-PRA-29
for (const failure of ["error 500", "corte de red"] as const) {
  test(`no guardada (${failure}): se avisa y la pregunta queda como estaba`, async ({
    page,
    request,
  }) => {
    const id = await published(unique("No guardada"));
    await enterAs(page, request, { resident: "R2" });
    await start(page, id);
    const url = "**/api/attempts/*/items/*";
    const fail = () =>
      page.route(url, (route) =>
        failure === "error 500" ? route.fulfill({ status: 500 }) : route.abort(),
      );
    const alert = (position: number) =>
      main(page)
        .getByRole("alert")
        .filter({ hasText: `No se ha guardado la respuesta de la pregunta ${position}.` });

    await fail();
    await option(page, "A. Opción 1").click();
    await expect(alert(1)).toBeVisible();
    await expect(saving(page)).toHaveCount(0);
    await expect(option(page, "A. Opción 1")).not.toBeChecked();
    await expect(option(page, "B. Opción 2")).not.toBeChecked();
    await expect(map(page).getByRole("button", { name: "Pregunta 1: en blanco" })).toBeVisible();
    await page.getByRole("button", { name: "Entregar simulacro" }).click();
    await expect(main(page).getByText("Has dejado 3 en blanco. ¿Entregar?")).toBeVisible();
    await page.getByRole("button", { name: "Seguir" }).click();

    // Con una respuesta ya guardada, el fallo al cambiarla deja la anterior.
    await page.unroute(url);
    await choose(page, "A. Opción 1");
    await expect(alert(1)).toHaveCount(0);
    await fail();
    await option(page, "B. Opción 2").click();
    await expect(alert(1)).toBeVisible();
    await expect(saving(page)).toHaveCount(0);
    await expect(option(page, "A. Opción 1")).toBeChecked();
    await expect(option(page, "B. Opción 2")).not.toBeChecked();
  });
}

// Cubre: CA-PRA-28
test("390: configuración, intento, revisión e historial no desbordan", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = await published(unique("Un-módulo-de-nombre-bastante-largo-para-el-móvil"));
  await enterAs(page, request, { resident: "R2" });

  await page.goto(`/modulos/${id}/simulacro`);
  await expect(page.getByRole("button", { name: "Empezar simulacro" })).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Empezar simulacro" }).click();
  await expect(title(page, 1)).toBeVisible();
  await choose(page, "A. Opción 1");
  await page.getByRole("button", { name: "Entregar simulacro" }).click();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Sí, entregar" }).click();
  await expect(main(page).getByText(/^Nota:/)).toBeVisible();
  await expectNoOverflow(page);
  await page.goto("/simulacros");
  await expect(history(page)).toHaveCount(1);
  await expectNoOverflow(page);
});

// Cubre: CA-PRA-29
test("ficha: «Generar simulacro» solo para el residente de un módulo que los permite", async ({
  page,
  browser,
  request,
}) => {
  const allowed = await published(unique("Con simulacros"));
  const denied = await published(unique("Sin simulacros"), { simulationsAllowed: false });
  await enterAs(page, request, { resident: "R2" });
  await page.goto(`/modulos/${denied}`);
  await expect(main(page).getByRole("link", { name: "Continuar con el estudio" })).toBeVisible();
  await expect(generate(page)).toHaveCount(0);
  await page.goto(`/modulos/${allowed}`);
  await expect(generate(page)).toBeVisible();

  const context = await browser.newContext({ extraHTTPHeaders: ownIp() });
  const tutor = await context.newPage();
  await enterAs(tutor, request, { tutor: ["R2"] });
  await tutor.goto(`/modulos/${allowed}`);
  await expect(main(tutor).getByRole("link", { name: "Banco de preguntas" })).toBeVisible();
  await expect(generate(tutor)).toHaveCount(0);
  await context.close();
});

import type { HealthResponse } from "@aeris/shared";
import type { Hono } from "hono";

export interface HealthDeps {
  checkDb: () => Promise<boolean>;
  checkStorage: () => Promise<boolean>;
}

const TIMEOUT_MS = 2000;

/** Una comprobación que falla o tarda demasiado cuenta como caída. */
async function probe(check: () => Promise<boolean>): Promise<"up" | "down"> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), TIMEOUT_MS);
  });
  try {
    return (await Promise.race([check(), timeout])) ? "up" : "down";
  } catch {
    return "down";
  } finally {
    clearTimeout(timer);
  }
}

export function registerHealth(app: Hono, deps: HealthDeps): void {
  app.get("/api/health", async (c) => {
    const [db, storage] = await Promise.all([probe(deps.checkDb), probe(deps.checkStorage)]);
    const ok = db === "up" && storage === "up";
    const body: HealthResponse = { status: ok ? "ok" : "degraded", db, storage };
    return c.json(body, ok ? 200 : 503);
  });
}

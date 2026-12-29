import { APP_NAME } from "@aeris/shared";
import { createRoute } from "@tanstack/react-router";
import { Button } from "../components/ui/button";
import { rootRoute } from "./root";

function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-serif text-4xl text-ink">{APP_NAME}</h1>
      <p className="text-muted">Campus en preparación.</p>
      <Button disabled>Entrar al campus</Button>
    </main>
  );
}

export const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HomePage,
});

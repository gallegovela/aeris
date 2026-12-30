// Portada pública (M01): sin armazón y sin más llamadas que `GET /api/me`.
import { createRoute } from "@tanstack/react-router";
import { About } from "../components/landing/About";
import { Hero } from "../components/landing/Hero";
import { landingCta } from "../components/landing/landing-cta";
import { LandingHeader } from "../components/landing/LandingHeader";
import { LANDING } from "../content/landing";
import { useMe } from "../hooks/use-me";
import { rootRoute } from "./root";

function LandingPage() {
  const me = useMe();
  // Si falla la consulta, se muestra el modo visitante.
  const cta = me.isPending ? undefined : landingCta(me.isError ? null : me.data);

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-col px-4">
        <LandingHeader accessTo={me.data ? "/inicio" : "/acceso"} />
        <main>
          <Hero cta={cta} />
          <About />
        </main>
        <footer className="border-t border-line py-6 text-center text-sm text-muted">
          <p>{LANDING.notice}</p>
        </footer>
      </div>
    </div>
  );
}

export const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: LandingPage,
});

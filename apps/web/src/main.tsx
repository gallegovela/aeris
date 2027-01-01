import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { emailRoute } from "./routes/acceso/email";
import { enterRoute } from "./routes/acceso/enter";
import { profileRoute } from "./routes/acceso/profile";
import { casesBankRoute } from "./routes/banco/cases";
import { bankRoute } from "./routes/banco/index";
import { moduleBankRoute } from "./routes/banco/module";
import { libraryRoute } from "./routes/biblioteca";
import { campusRoute } from "./routes/campus";
import { caseRoute } from "./routes/casos/case";
import { caseListRoute } from "./routes/casos/list";
import { completeDataRoute } from "./routes/completar-datos";
import { courseRoute } from "./routes/cursos/course";
import { coursesRoute } from "./routes/cursos/index";
import { landingRoute } from "./routes/index";
import { inicioRoute } from "./routes/inicio";
import { myProfileRoute } from "./routes/mi-perfil";
import { modulesRoute } from "./routes/modulos/index";
import { moduleRoute } from "./routes/modulos/module";
import { studyRoute } from "./routes/modulos/study";
import { rootRoute } from "./routes/root";
import { attemptRoute } from "./routes/simulacros/attempt";
import { simulationsRoute } from "./routes/simulacros/index";
import { newSimulationRoute } from "./routes/simulacros/new";
import "./styles/index.css";

const router = createRouter({
  routeTree: rootRoute.addChildren([
    landingRoute,
    emailRoute,
    enterRoute,
    profileRoute,
    completeDataRoute,
    campusRoute.addChildren([
      inicioRoute,
      myProfileRoute,
      coursesRoute,
      courseRoute,
      modulesRoute,
      moduleRoute,
      studyRoute,
      newSimulationRoute,
      simulationsRoute,
      attemptRoute,
      bankRoute,
      moduleBankRoute,
      casesBankRoute,
      caseListRoute,
      caseRoute,
      libraryRoute,
    ]),
  ]),
});
const queryClient = new QueryClient();

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const container = document.getElementById("root");
if (!container) throw new Error("Falta el elemento #root");

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

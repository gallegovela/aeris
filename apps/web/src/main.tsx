import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { emailRoute } from "./routes/acceso/email";
import { enterRoute } from "./routes/acceso/enter";
import { profileRoute } from "./routes/acceso/profile";
import { completeDataRoute } from "./routes/completar-datos";
import { courseRoute } from "./routes/cursos/course";
import { coursesRoute } from "./routes/cursos/index";
import { homeRoute } from "./routes/home";
import { myProfileRoute } from "./routes/mi-perfil";
import { rootRoute } from "./routes/root";
import "./styles/index.css";

const router = createRouter({
  routeTree: rootRoute.addChildren([
    homeRoute,
    emailRoute,
    enterRoute,
    profileRoute,
    completeDataRoute,
    myProfileRoute,
    coursesRoute,
    courseRoute,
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

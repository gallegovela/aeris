// Ruta sin segmento: todo lo que cuelga de ella exige sesión y lleva el armazón.
import { createRoute, Navigate, Outlet } from "@tanstack/react-router";
import { AppShell } from "../components/layout/AppShell";
import { useMe } from "../hooks/use-me";
import { rootRoute } from "./root";

function CampusLayout() {
  const me = useMe();

  if (me.isPending) return <p className="p-6 text-muted">Cargando…</p>;
  if (me.isError) {
    return (
      <p role="alert" className="p-6 text-danger">
        {me.error.message}
      </p>
    );
  }
  if (me.data === null) return <Navigate to="/acceso" />;

  return (
    <AppShell me={me.data}>
      <Outlet />
    </AppShell>
  );
}

export const campusRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "campus",
  component: CampusLayout,
});

import { pendingProfileStep } from "@aeris/shared";
import { createRootRoute, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { AppNav } from "../components/app-nav";
import { useMe } from "../hooks/use-me";

const STEPS = { accept: "/acceso/perfil", complete: "/completar-datos" } as const;
/** Entrar al campus no exige tener los datos completos. */
const OPEN = ["/acceso", "/acceso/entrar"];

function Root() {
  const me = useMe();
  const pathname = useLocation({ select: (location) => location.pathname });
  const step = me.data ? pendingProfileStep(me.data) : null;

  if (step && pathname !== STEPS[step] && !OPEN.includes(pathname)) {
    return <Navigate to={STEPS[step]} />;
  }

  return (
    <>
      <AppNav me={me.data} />
      <Outlet />
    </>
  );
}

export const rootRoute = createRootRoute({ component: Root });

import { pendingProfileStep } from "@aeris/shared";
import { createRootRoute, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { useMe } from "../hooks/use-me";

const STEPS = { accept: "/acceso/perfil", complete: "/completar-datos" } as const;
/** La portada y el acceso no exigen tener los datos completos. */
const OPEN = ["/", "/acceso", "/acceso/entrar"];

function Root() {
  const me = useMe();
  const pathname = useLocation({ select: (location) => location.pathname });
  const step = me.data ? pendingProfileStep(me.data) : null;

  if (step && pathname !== STEPS[step] && !OPEN.includes(pathname)) {
    return <Navigate to={STEPS[step]} />;
  }

  return <Outlet />;
}

export const rootRoute = createRootRoute({ component: Root });

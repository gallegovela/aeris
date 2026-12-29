// Pantalla provisional (RF-AUT-14): la portada es de `landing` y el menú, de `layout`.
import { APP_NAME, type MeResponse } from "@aeris/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createRoute, Link } from "@tanstack/react-router";
import { Button } from "../components/ui/button";
import { ME_KEY, useMe } from "../hooks/use-me";
import { postJson } from "../lib/api";
import { rootRoute } from "./root";

const ROLES = { resident: "Residente", tutor: "Tutor", admin: "Administrador" } as const;

function statusText(membership: NonNullable<MeResponse["membership"]>): string {
  if (membership.status === "active") return ROLES[membership.role];
  return membership.status === "pending" ? "Solicitud pendiente" : "Acceso no disponible";
}

function Session({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ME_KEY });
  const logout = useMutation({
    mutationFn: () => postJson("/api/auth/logout"),
    onSettled: refresh,
  });
  const switchHospital = useMutation({
    mutationFn: (hospitalId: string) => postJson("/api/session/switch", { hospitalId }),
    onSettled: refresh,
  });
  const active = me.memberships.filter((m) => m.status === "active");
  const error = logout.error ?? switchHospital.error;

  return (
    <>
      <p className="text-muted">Sesión iniciada</p>
      {me.hospital && <p className="font-serif text-xl text-ink">{me.hospital.name}</p>}
      {me.membership && <p>{statusText(me.membership)}</p>}
      {!me.membership && me.platformRoles.includes("platform_admin") && <p>Plataforma</p>}
      {!me.membership && active.length > 1 && <p>Elige un hospital</p>}
      {active.length > 1 && (
        <div className="flex flex-col gap-2">
          {active.map((m) => (
            <Button
              key={m.hospitalId}
              variant="outline"
              aria-pressed={m.hospitalId === me.hospital?.id}
              disabled={switchHospital.isPending}
              onClick={() => switchHospital.mutate(m.hospitalId)}
            >
              {m.hospitalName}
            </Button>
          ))}
        </div>
      )}
      {me.requestable.length > 0 && (
        <Button asChild>
          <Link to="/acceso/perfil">Crear mi perfil</Link>
        </Button>
      )}
      <Button variant="outline" disabled={logout.isPending} onClick={() => logout.mutate()}>
        Cerrar sesión
      </Button>
      {error && (
        <p role="alert" className="text-danger">
          {error.message}
        </p>
      )}
    </>
  );
}

function HomePage() {
  const me = useMe();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-serif text-4xl text-ink">{APP_NAME}</h1>
      {me.isPending && <p className="text-muted">Cargando…</p>}
      {me.isError && (
        <p role="alert" className="text-danger">
          {me.error.message}
        </p>
      )}
      {me.data === null && (
        <Button asChild>
          <Link to="/acceso">Entrar al campus</Link>
        </Button>
      )}
      {me.data && <Session me={me.data} />}
    </main>
  );
}

export const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HomePage,
});

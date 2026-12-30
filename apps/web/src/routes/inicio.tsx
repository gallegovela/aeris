// Inicio provisional (RF-NAV-10): los indicadores llegan en una pieza posterior.
import type { MeResponse } from "@aeris/shared";
import { createRoute, Link } from "@tanstack/react-router";
import { Button } from "../components/ui/button";
import { useMe } from "../hooks/use-me";
import { useSwitchHospital } from "../hooks/use-switch-hospital";
import { grantLines } from "../lib/grant";
import { campusRole, membershipRoles, ROLE_LABELS } from "../lib/roles";
import { campusRoute } from "./campus";

function Home({ me }: { me: MeResponse }) {
  const switchHospital = useSwitchHospital();
  const { account, hospital, membership, invitations } = me;
  const active = me.memberships.filter((m) => m.status === "active");
  const platform = me.platformRoles.includes("platform_admin");
  const current = membership?.status === "active" ? membership : null;
  const role = campusRole(me);
  const noAccess =
    membership?.status === "suspended" ||
    (!membership && active.length === 0 && invitations.length === 0 && !platform);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-6 break-words">
      <h1 className="font-serif text-3xl text-ink">
        {account.firstName ? `Hola, ${account.firstName}` : "Hola"}
      </h1>
      {hospital && <p className="font-serif text-xl text-ink">{hospital.name}</p>}
      {role && <p className="font-medium text-ink">{ROLE_LABELS[role]}</p>}
      {current && grantLines(false, current.enrollments).map((line) => <p key={line}>{line}</p>)}
      {current && membershipRoles(me).length === 0 && <p>Sin cursos asignados</p>}
      {noAccess && <p>Acceso no disponible</p>}
      {!membership && active.length > 0 && !platform && <p>Elige un hospital</p>}
      {!current && active.length > 0 && (
        <div className="flex flex-col gap-2">
          {active.map((m) => (
            <Button
              key={m.hospitalId}
              variant="outline"
              disabled={switchHospital.isPending}
              onClick={() => switchHospital.mutate(m.hospitalId)}
            >
              {m.hospitalName}
            </Button>
          ))}
        </div>
      )}
      {switchHospital.error && (
        <p role="alert" className="text-danger">
          {switchHospital.error.message}
        </p>
      )}
      {invitations.length > 0 && (
        <Button asChild className="self-start">
          <Link to="/acceso/perfil">Crear mi perfil</Link>
        </Button>
      )}
      {role && (
        <p className="rounded-md bg-success-soft p-4">Próximamente verás aquí tu actividad.</p>
      )}
    </div>
  );
}

function HomePage() {
  const me = useMe();
  // La sesión y sus errores los resuelve el armazón.
  return me.data ? <Home me={me.data} /> : null;
}

export const inicioRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/inicio",
  component: HomePage,
});

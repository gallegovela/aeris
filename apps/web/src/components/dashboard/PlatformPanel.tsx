import type { HospitalFigures, PlatformDashboard } from "@aeris/shared";
import { usePlatformDashboard } from "../../hooks/use-dashboard";
import { Block, card, Pending, Stat, Stats } from "./Stat";

function Figures({ figures }: { figures: HospitalFigures }) {
  const { activeUsers, invitations, people } = figures;
  return (
    <Stats>
      <Stat label="Activos (7 días)" value={activeUsers.last7Days.total} />
      <Stat label="Activos (30 días)" value={activeUsers.last30Days.total} />
      <Stat label="Altas (30 días)" value={figures.newMembers30Days} />
      <Stat label="Residentes" value={people.residents} />
      <Stat label="Tutores" value={people.tutors} />
      <Stat label="Cursos sin tutor" value={people.coursesWithoutTutor} />
      <Stat label="Invitaciones pendientes" value={invitations.pending} />
      <Stat label="Sin usar más de 7 días" value={invitations.pendingOver7Days} />
      <Stat label="Aceptadas (30 días)" value={invitations.accepted30Days} />
      <Stat label="Suspendidos" value={figures.suspended} />
    </Stats>
  );
}

function Hospitals({ data }: { data: PlatformDashboard }) {
  return (
    <>
      <ul className="flex flex-col gap-2">
        {data.hospitals.map((hospital) => (
          <li key={hospital.hospitalId} className={`${card} flex flex-col gap-2`}>
            <h3 className="font-medium text-ink">{hospital.hospitalName}</h3>
            <Figures figures={hospital.figures} />
          </li>
        ))}
      </ul>
      <section aria-label="Totales" className={`${card} flex flex-col gap-2`}>
        <h3 className="font-medium text-ink">Totales</h3>
        <Figures figures={data.totals} />
      </section>
      <p className="text-sm text-muted">
        Los totales suman membresías: quien está en dos hospitales cuenta dos veces.
      </p>
    </>
  );
}

export function PlatformPanel({ scope, chosen }: { scope: string; chosen: boolean }) {
  const dashboard = usePlatformDashboard(scope);

  return (
    <Block title="Todos los hospitales">
      {dashboard.data ? <Hospitals data={dashboard.data} /> : <Pending error={dashboard.error} />}
      {!chosen && <p>Elige un hospital para ver su panel.</p>}
    </Block>
  );
}

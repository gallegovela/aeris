import type { TutorDashboard } from "@aeris/shared";
import { useTutorDashboard } from "../../hooks/use-dashboard";
import { ComingSoon } from "./ComingSoon";
import { Block, card, Pending, Stat, Stats } from "./Stat";

const BLOCKS = ["Preguntas confirmadas", "Fechas límite", "Logros por validar"];

function Figures({ data }: { data: TutorDashboard }) {
  return (
    <>
      <Block title="Alumnos por curso">
        {data.courses.length === 0 ? (
          <p>No tienes cursos que gestionar</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {data.courses.map((course) => (
              <li key={course.courseId} className={`${card} flex flex-col gap-2`}>
                <h3 className="font-medium text-ink">
                  {course.courseName} · {course.itineraryName}
                </h3>
                <dl>
                  <Stat label="Alumnos" value={course.residents} />
                </dl>
              </li>
            ))}
          </ul>
        )}
      </Block>
      <Block title="Actividad">
        <dl>
          <Stat label="Alumnos que han entrado en 7 días" value={data.activeResidents7Days} />
        </dl>
      </Block>
      <Block title="Invitaciones">
        <Stats>
          <Stat label="Mis invitaciones pendientes" value={data.pendingInvitations} />
        </Stats>
      </Block>
      <Block title="Avance">
        <dl>
          <Stat label="Preguntas hechas" value={`${data.progress.done} / ${data.progress.total}`} />
        </dl>
      </Block>
      <Block title="Atención">
        <dl>
          <Stat label="Residentes con retraso o fuera de plazo" value={data.residentsAtRisk} />
        </dl>
      </Block>
    </>
  );
}

export function TutorPanel({ scope }: { scope: string }) {
  const dashboard = useTutorDashboard(scope);

  return (
    <>
      {dashboard.data ? (
        <Figures data={dashboard.data} />
      ) : (
        <Pending error={dashboard.error} />
      )}
      <ComingSoon blocks={BLOCKS} />
    </>
  );
}

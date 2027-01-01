import type { AdminDashboard } from "@aeris/shared";
import { useAdminDashboard } from "../../hooks/use-dashboard";
import { ComingSoon } from "./ComingSoon";
import { ReviewBlock } from "./ReviewBlock";
import { Block, card, Pending, Stat, Stats } from "./Stat";

const BLOCKS = ["Contenido", "Preguntas confirmadas"];

function ActiveUsers({
  title,
  users,
}: {
  title: string;
  users: AdminDashboard["activeUsers"]["last7Days"];
}) {
  return (
    <section aria-label={title} className={`${card} flex flex-col gap-2`}>
      <h3 className="font-medium text-ink">{title}</h3>
      <dl className="grid grid-cols-2 gap-3">
        <Stat label="Total" value={users.total} />
        <Stat label="Administradores" value={users.admin} />
        <Stat label="Tutores" value={users.tutor} />
        <Stat label="Residentes" value={users.resident} />
      </dl>
    </section>
  );
}

function Figures({ data }: { data: AdminDashboard }) {
  return (
    <>
      <ReviewBlock value={data.achievementsToReview} />
      <Block title="Usuarios activos">
        <div className="grid gap-2 sm:grid-cols-2">
          <ActiveUsers title="Últimos 7 días" users={data.activeUsers.last7Days} />
          <ActiveUsers title="Últimos 30 días" users={data.activeUsers.last30Days} />
        </div>
      </Block>
      <Block title="Altas y suspensiones">
        <Stats>
          <Stat label="Altas (30 días)" value={data.newMembers30Days} />
          <Stat label="Suspendidos" value={data.suspended} />
        </Stats>
      </Block>
      <Block title="Invitaciones">
        <Stats>
          <Stat label="Pendientes" value={data.invitations.pending} />
          <Stat label="Sin usar más de 7 días" value={data.invitations.pendingOver7Days} />
          <Stat label="Aceptadas (30 días)" value={data.invitations.accepted30Days} />
        </Stats>
      </Block>
      <Block title="Personas por curso">
        <ul className="grid gap-2 sm:grid-cols-2">
          {data.courses.map((course) => (
            <li key={course.courseId} className={`${card} flex flex-col gap-2`}>
              <h3 className="font-medium text-ink">
                {course.courseName} · {course.itineraryName}
              </h3>
              <dl className="grid grid-cols-2 gap-3">
                <Stat label="Residentes" value={course.residents} />
                <Stat label="Tutores" value={course.tutors} />
              </dl>
              {course.tutors === 0 && (
                <p className="self-start rounded-md bg-surface px-2 py-1 text-sm font-medium text-danger">
                  Curso sin tutor
                </p>
              )}
            </li>
          ))}
        </ul>
      </Block>
    </>
  );
}

export function AdminPanel({ scope }: { scope: string }) {
  const dashboard = useAdminDashboard(scope);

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

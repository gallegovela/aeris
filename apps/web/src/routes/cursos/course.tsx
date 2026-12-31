// Panel de un curso: alumnos, invitaciones e invitar.
import type { InvitationsResponse, StudentsResponse } from "@aeris/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createRoute } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { Button } from "../../components/ui/button";
import { useCourses } from "../../hooks/use-courses";
import { useMe } from "../../hooks/use-me";
import { apiFetch, deleteJson } from "../../lib/api";
import { cacheScope } from "../../lib/cache-scope";
import { campusRoute } from "../campus";
import { InviteForm } from "./invite-form";

const STATUS = { active: "Activo", suspended: "Suspendido" } as const;
const ROLES = { resident: "Residente", tutor: "Tutor" } as const;
const card = "flex min-w-0 flex-col gap-1 rounded-md border border-line bg-white p-4 break-words";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="font-serif text-2xl text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Students({ students }: { students: StudentsResponse["students"] }) {
  if (students.length === 0) return <p>Sin alumnos</p>;
  return (
    <ul className="flex flex-col gap-2">
      {students.map((student) => {
        const name = [student.firstName, student.lastName].filter(Boolean).join(" ");
        return (
          <li key={student.membershipId} className={card}>
            <p className="font-medium text-ink">{student.alias}</p>
            <p className="text-muted">{STATUS[student.status]}</p>
            {name && <p>{name}</p>}
            {student.email && <p>{student.email}</p>}
          </li>
        );
      })}
    </ul>
  );
}

function InvitationCard({
  invitation,
  courseId,
  onChange,
}: {
  invitation: InvitationsResponse["invitations"][number];
  courseId: string;
  onChange: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const withdraw = useMutation({
    mutationFn: () => deleteJson(`/api/courses/${courseId}/invitations/${invitation.id}`),
    onSettled: onChange,
  });

  return (
    <li className={card}>
      <p className="font-medium text-ink">{invitation.email}</p>
      {invitation.alias && <p>{invitation.alias}</p>}
      <p className="text-muted">{ROLES[invitation.role]}</p>
      <p className="text-muted">{invitation.status === "pending" ? "Pendiente" : "Aceptada"}</p>
      {invitation.withdrawable && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          disabled={withdraw.isPending}
          onClick={() => (confirming ? withdraw.mutate() : setConfirming(true))}
        >
          {confirming ? "Confirmar retirada" : "Retirar"}
        </Button>
      )}
      {withdraw.error && (
        <p role="alert" className="text-sm text-danger">
          {withdraw.error.message}
        </p>
      )}
    </li>
  );
}

function Panel({ scope, courseId }: { scope: string; courseId: string }) {
  const queryClient = useQueryClient();
  const courses = useCourses(scope);
  const key = ["course", scope, courseId];
  const base = `/api/courses/${courseId}`;
  const students = useQuery({
    queryKey: [...key, "students"],
    queryFn: () => apiFetch<StudentsResponse>(`${base}/students`),
    retry: false,
  });
  const invitations = useQuery({
    queryKey: [...key, "invitations"],
    queryFn: () => apiFetch<InvitationsResponse>(`${base}/invitations`),
    retry: false,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const course = courses.data?.courses.find((c) => c.id === courseId);
  // Sin permiso o sin curso: solo su mensaje.
  const error = students.error ?? invitations.error;

  return (
    <>
      <h1 className="font-serif text-3xl text-ink">
        {course ? `${course.name} · ${course.itineraryName}` : "Curso"}
      </h1>
      {error ? (
        <p role="alert" className="text-danger">
          {error.message}
        </p>
      ) : !students.data || !invitations.data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <>
          <Section title="Alumnos">
            <Students students={students.data.students} />
          </Section>
          <Section title="Invitaciones">
            {invitations.data.invitations.length === 0 ? (
              <p>Sin invitaciones</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {invitations.data.invitations.map((invitation) => (
                  // Una invitación puede salir dos veces: como residente y como tutor.
                  <InvitationCard
                    key={`${invitation.id}-${invitation.role}`}
                    invitation={invitation}
                    courseId={courseId}
                    onChange={refresh}
                  />
                ))}
              </ul>
            )}
          </Section>
          {course && course.inviteRoles.length > 0 && (
            <Section title="Invitar">
              <InviteForm
                courseId={courseId}
                roles={course.inviteRoles}
                canEnroll={course.canEnroll}
                onChange={refresh}
              />
            </Section>
          )}
        </>
      )}
    </>
  );
}

function CoursePage() {
  const me = useMe();
  const { courseId } = courseRoute.useParams();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-6">
      {me.data?.hospital && (
        <Panel key={courseId} scope={cacheScope(me.data)} courseId={courseId} />
      )}
      {me.data && !me.data.hospital && <p>No tienes cursos que gestionar</p>}
    </div>
  );
}

export const courseRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/cursos/$courseId",
  component: CoursePage,
});

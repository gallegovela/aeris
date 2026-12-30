// Cursos que gestiona quien ha entrado: todos (administrador) o los suyos (tutor).
import { createRoute, Link, Navigate } from "@tanstack/react-router";
import { useMe } from "../../hooks/use-me";
import { useCourses } from "../../hooks/use-courses";
import { rootRoute } from "../root";

function CourseList({ membershipId }: { membershipId: string }) {
  const courses = useCourses(membershipId);

  if (courses.isPending) return <p className="text-muted">Cargando…</p>;
  if (courses.isError) {
    return (
      <p role="alert" className="text-danger">
        {courses.error.message}
      </p>
    );
  }
  if (courses.data.courses.length === 0) return <p>No tienes cursos que gestionar</p>;
  return (
    <ul className="flex flex-col gap-2">
      {courses.data.courses.map((course) => (
        <li key={course.id}>
          <Link
            to="/cursos/$courseId"
            params={{ courseId: course.id }}
            className="block rounded-md border border-line bg-white p-4 text-ink hover:bg-surface"
          >
            {course.name} · {course.itineraryName}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function CoursesPage() {
  const me = useMe();

  if (me.data === null) return <Navigate to="/acceso" />;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Cursos</h1>
      {me.isPending && <p className="text-muted">Cargando…</p>}
      {me.data?.membership && <CourseList membershipId={me.data.membership.id} />}
      {me.data && !me.data.membership && <p>No tienes cursos que gestionar</p>}
    </main>
  );
}

export const coursesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/cursos",
  component: CoursesPage,
});

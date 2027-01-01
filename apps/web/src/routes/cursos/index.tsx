// Cursos que gestiona quien ha entrado: todos (administrador) o los suyos (tutor).
import { createRoute, Link } from "@tanstack/react-router";
import { useMe } from "../../hooks/use-me";
import { useCourses } from "../../hooks/use-courses";
import { cacheScope } from "../../lib/cache-scope";
import { campusRoute } from "../campus";

function CourseList({ scope }: { scope: string }) {
  const courses = useCourses(scope);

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

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Cursos</h1>
      {me.data?.hospital && <CourseList scope={cacheScope(me.data)} />}
      {me.data && !me.data.hospital && <p>No tienes cursos que gestionar</p>}
    </div>
  );
}

export const coursesRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/cursos",
  component: CoursesPage,
});

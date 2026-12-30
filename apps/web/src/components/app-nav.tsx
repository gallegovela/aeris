// Navegación mínima hasta que exista el menú lateral (`layout`).
import { type MeResponse, pendingProfileStep } from "@aeris/shared";
import { Link } from "@tanstack/react-router";

const linkClass = "rounded-md px-3 py-2 text-sm font-medium text-white underline-offset-4";
const active = { className: "underline" };

export function AppNav({ me }: { me: MeResponse | null | undefined }) {
  if (!me || pendingProfileStep(me) !== null) return null;
  const { membership } = me;
  const manages =
    membership?.status === "active" &&
    (membership.isAdmin || membership.enrollments.some((e) => e.role === "tutor"));

  return (
    <nav aria-label="Principal" className="flex flex-wrap justify-center gap-1 bg-nav p-2">
      <Link to="/" className={linkClass} activeProps={active} activeOptions={{ exact: true }}>
        Inicio
      </Link>
      <Link to="/mi-perfil" className={linkClass} activeProps={active}>
        Mi perfil
      </Link>
      {manages && (
        <Link to="/cursos" className={linkClass} activeProps={active}>
          Cursos
        </Link>
      )}
    </nav>
  );
}

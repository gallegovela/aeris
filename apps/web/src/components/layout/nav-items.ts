// Menú del campus como función pura (RF-NAV-02). Ocultar no es seguridad.
import type { MeResponse } from "@aeris/shared";
import { membershipRoles, platformConsults } from "../../lib/roles";

export type NavItemId =
  | "home"
  | "modules"
  | "simulations"
  | "question-bank"
  | "library"
  | "progress"
  | "achievements"
  | "ranking"
  | "courses"
  | "tracking"
  | "achievement-review"
  | "staff-ranking"
  | "profiles"
  | "hospitals"
  | "platform-admins";

/** Sin `to`: «Próximamente». */
export type NavItem = {
  id: NavItemId;
  label: string;
  to?:
    | "/inicio"
    | "/cursos"
    | "/modulos"
    | "/banco"
    | "/biblioteca"
    | "/mi-progreso"
    | "/seguimiento";
};

export type NavSection = {
  id: "top" | "campus" | "training" | "tutoring" | "admin" | "platform";
  title: string | null;
  items: NavItem[];
};

type Roles = ("admin" | "tutor" | "resident")[] | "all" | "platform";

const everyone: Roles = ["resident", "tutor", "admin"];
const staff: Roles = ["tutor", "admin"];
const resident: Roles = ["resident"];

const MENU: (Omit<NavSection, "items"> & { items: (NavItem & { roles: Roles })[] })[] = [
  {
    id: "top",
    title: null,
    items: [{ id: "home", label: "Inicio", to: "/inicio", roles: "all" }],
  },
  {
    id: "campus",
    title: "Campus",
    items: [
      { id: "modules", label: "Módulos", to: "/modulos", roles: everyone },
      { id: "simulations", label: "Simulacros", roles: resident },
      { id: "question-bank", label: "Banco de preguntas", to: "/banco", roles: staff },
      { id: "library", label: "Biblioteca", to: "/biblioteca", roles: everyone },
    ],
  },
  {
    id: "training",
    title: "Formación",
    items: [
      { id: "progress", label: "Mi progreso", to: "/mi-progreso", roles: resident },
      { id: "achievements", label: "Logros", roles: resident },
      { id: "ranking", label: "Ranking anual", roles: resident },
    ],
  },
  {
    id: "tutoring",
    title: "Tutoría",
    items: [
      { id: "courses", label: "Cursos", to: "/cursos", roles: staff },
      { id: "tracking", label: "Seguimiento", to: "/seguimiento", roles: staff },
      { id: "achievement-review", label: "Logros", roles: staff },
      { id: "staff-ranking", label: "Ranking anual", roles: staff },
    ],
  },
  {
    id: "admin",
    title: "Administración",
    items: [{ id: "profiles", label: "Perfiles", roles: ["admin"] }],
  },
  {
    id: "platform",
    title: "Plataforma",
    items: [
      { id: "hospitals", label: "Hospitales", roles: "platform" },
      { id: "platform-admins", label: "Administradores de plataforma", roles: "platform" },
    ],
  },
];

export function navFor(
  me: Pick<MeResponse, "membership" | "platformRoles" | "hospital">,
): NavSection[] {
  // La consulta de plataforma suma las opciones del administrador.
  const mine = [...membershipRoles(me), ...(platformConsults(me) ? ["admin" as const] : [])];
  const platform = me.platformRoles.includes("platform_admin");
  const visible = (roles: Roles) => {
    if (roles === "all") return true;
    if (roles === "platform") return platform;
    return roles.some((role) => mine.includes(role));
  };

  return MENU.map((section) => ({
    ...section,
    items: section.items
      .filter((item) => visible(item.roles))
      .map(({ id, label, to }) => ({ id, label, ...(to ? { to } : {}) })),
  })).filter((section) => section.items.length > 0);
}

/** Sección de las migas. */
export function sectionTitle(pathname: string): string {
  if (pathname === "/inicio") return "Inicio";
  if (pathname === "/cursos" || pathname.startsWith("/cursos/")) return "Cursos";
  if (pathname === "/modulos" || pathname.startsWith("/modulos/")) return "Módulos";
  if (pathname.startsWith("/casos/")) return "Módulos";
  if (pathname === "/banco" || pathname.startsWith("/banco/")) return "Banco de preguntas";
  if (pathname === "/biblioteca") return "Biblioteca";
  if (pathname === "/mi-perfil") return "Mi perfil";
  if (pathname === "/mi-progreso") return "Mi progreso";
  if (pathname === "/seguimiento") return "Seguimiento";
  return "";
}

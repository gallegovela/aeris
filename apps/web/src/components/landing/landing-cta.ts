// Botón principal y estado de la portada (RF-POR-02).
import type { MeResponse } from "@aeris/shared";
import { campusRole, ROLE_LABELS } from "../../lib/roles";

export type LandingCta = {
  button: {
    label: "Entrar al campus" | "Crear mi perfil";
    to: "/acceso" | "/inicio" | "/acceso/perfil";
  } | null;
  status: string | null;
};

const SIGNED_IN = "Sesión iniciada";

export function landingCta(me: MeResponse | null): LandingCta {
  if (!me) return { button: { label: "Entrar al campus", to: "/acceso" }, status: null };

  const hasAccess =
    me.memberships.some((m) => m.status === "active") ||
    me.platformRoles.includes("platform_admin");
  if (hasAccess) {
    const role = campusRole(me);
    return {
      button: { label: "Entrar al campus", to: "/inicio" },
      status: role ? `${SIGNED_IN} · ${ROLE_LABELS[role]}` : SIGNED_IN,
    };
  }
  if (me.invitations.length > 0) {
    return { button: { label: "Crear mi perfil", to: "/acceso/perfil" }, status: SIGNED_IN };
  }
  return { button: null, status: `${SIGNED_IN} · Acceso no disponible` };
}

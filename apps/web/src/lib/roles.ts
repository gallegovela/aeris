// Roles y nombre visible de quien ha entrado. Solo presentación: el permiso es del servidor.
import { type MeResponse, rolesOf } from "@aeris/shared";

export type CampusRole = "platform_admin" | "admin" | "tutor" | "resident";

export const ROLE_LABELS: Record<CampusRole, string> = {
  platform_admin: "Administrador de plataforma",
  admin: "Administrador",
  tutor: "Tutor",
  resident: "Residente",
};

/** Roles de la membresía del hospital activo; [] sin membresía o suspendida. */
export function membershipRoles(
  me: Pick<MeResponse, "membership">,
): ("admin" | "tutor" | "resident")[] {
  const { membership } = me;
  if (!membership || membership.status !== "active") return [];
  return rolesOf(membership).filter((role) => role !== "member");
}

/** El mayor: platform_admin > admin > tutor > resident; `null` sin ninguno. */
export function campusRole(
  me: Pick<MeResponse, "membership" | "platformRoles">,
): CampusRole | null {
  if (me.platformRoles.includes("platform_admin")) return "platform_admin";
  const roles = membershipRoles(me);
  return (["admin", "tutor", "resident"] as const).find((role) => roles.includes(role)) ?? null;
}

/** Rol de plataforma con un hospital elegido: ve además como su administrador. */
export function platformConsults(me: Pick<MeResponse, "platformRoles" | "hospital">): boolean {
  return me.platformRoles.includes("platform_admin") && me.hospital !== null;
}

/** Consulta sin membresía activa en él: se indica «Solo consulta». */
export function consultOnly(
  me: Pick<MeResponse, "platformRoles" | "hospital" | "membership">,
): boolean {
  return platformConsults(me) && me.membership?.status !== "active";
}

/** Alias de la membresía; si no hay, nombre y apellidos; si no, el correo. */
export function displayName(me: Pick<MeResponse, "account" | "membership">): string {
  const { account, membership } = me;
  const fullName = [account.firstName, account.lastName].filter(Boolean).join(" ");
  return membership?.alias || fullName || account.email;
}

// Qué panel de Inicio se muestra (RF-DSH-01). Ocultar no es seguridad.
import type { MeResponse } from "@aeris/shared";
import { membershipRoles } from "./roles";

export type DashboardView = { platform: boolean; panel: "admin" | "tutor" | "resident" | null };

export function dashboardView(
  me: Pick<MeResponse, "membership" | "platformRoles" | "hospital">,
): DashboardView {
  if (me.platformRoles.includes("platform_admin")) {
    return { platform: true, panel: me.hospital ? "admin" : null };
  }
  const roles = membershipRoles(me);
  const panel = (["admin", "tutor", "resident"] as const).find((role) => roles.includes(role));
  return { platform: false, panel: panel ?? null };
}

// Líneas «rol · curso · itinerario» de una membresía o de una invitación.
import type { MeResponse } from "@aeris/shared";

const ROLES = { resident: "Residente", tutor: "Tutor" } as const;

export function grantLines(
  isAdmin: boolean,
  courses: MeResponse["invitations"][number]["courses"],
): string[] {
  return [
    ...(isAdmin ? ["Administrador"] : []),
    ...courses.map((c) => `${ROLES[c.role]} · ${c.courseName} · ${c.itineraryName}`),
  ];
}

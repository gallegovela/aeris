// Qué muestra el selector de hospital (RF-NAV-11).
import type { MeResponse } from "@aeris/shared";

export type HospitalChoices =
  | { kind: "select"; value: string; options: { id: string; name: string }[] }
  | { kind: "label"; name: string }
  | { kind: "none" };

export function hospitalChoices(
  me: Pick<MeResponse, "memberships" | "hospital">,
): HospitalChoices {
  const active = me.memberships.filter((m) => m.status === "active");
  const current = active.find((m) => m.hospitalId === me.hospital?.id);

  if (active.length > 1 || (active.length === 1 && !current)) {
    return {
      kind: "select",
      value: current?.hospitalId ?? "",
      options: active.map((m) => ({ id: m.hospitalId, name: m.hospitalName })),
    };
  }
  return me.hospital ? { kind: "label", name: me.hospital.name } : { kind: "none" };
}

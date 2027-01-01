// Qué muestra el selector de hospital (RF-NAV-11): los propios y, detrás, los
// que puede consultar el rol de plataforma.
import type { MeResponse } from "@aeris/shared";

export type HospitalChoices =
  | { kind: "select"; value: string; options: { id: string; name: string }[] }
  | { kind: "label"; name: string }
  | { kind: "none" };

export function hospitalChoices(
  me: Pick<MeResponse, "memberships" | "hospital" | "platformHospitals">,
): HospitalChoices {
  const own = me.memberships
    .filter((m) => m.status === "active")
    .map((m) => ({ id: m.hospitalId, name: m.hospitalName }));
  const foreign = me.platformHospitals
    .filter((h) => !own.some((option) => option.id === h.id))
    .map(({ id, name }) => ({ id, name }));
  const options = [...own, ...foreign];
  const current = options.find((option) => option.id === me.hospital?.id);

  if (options.length > 1 || (options.length === 1 && !current)) {
    return { kind: "select", value: current?.id ?? "", options };
  }
  return me.hospital ? { kind: "label", name: me.hospital.name } : { kind: "none" };
}

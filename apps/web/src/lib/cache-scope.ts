import type { MeResponse } from "@aeris/shared";

/** Para las claves de caché: no se mezclan cuentas, hospitales ni membresías. */
export function cacheScope(me: Pick<MeResponse, "account" | "hospital" | "membership">): string {
  return `${me.account.email}|${me.hospital?.id ?? ""}|${me.membership?.id ?? ""}`;
}

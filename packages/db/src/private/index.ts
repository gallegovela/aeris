// Acceso a los datos privados (RF-REG-08). Los repositorios de esta carpeta
// reciben un `PrivateScope` y filtran por sus dos campos.
import { type Actor, DomainError } from "@aeris/shared";

export * from "./attempts.js";
export { decidedVersionIds,findCaseDecision, insertCaseDecision } from "./case-decisions.js";
export * from "./study.js";

declare const ownerBrand: unique symbol;

export type PrivateScope = {
  readonly hospitalId: string;
  readonly ownerMembershipId: string;
  readonly [ownerBrand]: true;
};

/** El titular sale siempre del actor: no se puede construir para otra persona. */
export function asOwner(actor: Actor): PrivateScope {
  const { membership } = actor;
  if (!membership) throw new DomainError("Forbidden");
  if (membership.status !== "active") throw new DomainError("ProfileNotActive");
  return Object.freeze({
    hospitalId: membership.hospitalId,
    ownerMembershipId: membership.id,
  }) as PrivateScope;
}

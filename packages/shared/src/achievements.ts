// Reglas puras de logros.
import type { MembershipStatus } from "./permissions.js";

/** `doneOn` es un día, sin zona horaria. */
export function achievementYear(doneOn: string): number {
  return Number(doneOn.slice(0, 4));
}

export type ReviewViewer = {
  membershipId: string | null;
  asAdmin: boolean;
  courseIds: readonly string[];
};

export type ReviewOwner = {
  membershipId: string;
  status: MembershipStatus;
  courseIds: readonly string[];
};

/** RF-LOG-09: única definición de la cola y de «Logros por validar». */
export function inReviewScope(owner: ReviewOwner, viewer: ReviewViewer): boolean {
  return (
    owner.status === "active" &&
    owner.membershipId !== viewer.membershipId &&
    (viewer.asAdmin || owner.courseIds.some((id) => viewer.courseIds.includes(id)))
  );
}

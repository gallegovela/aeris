import {
  findAccount,
  findInvitedHospitals,
  findMemberships,
  type MembershipRecord,
} from "@aeris/db";
import {
  type Actor,
  currentCourse,
  DomainError,
  madridToday,
  type MeResponse,
  type MembershipView,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";

export function toMembershipView(
  record: Omit<MembershipRecord, "hospitalName" | "hospitalSlug">,
  today: string,
): MembershipView {
  const { id, hospitalId, alias, role, status, course, joinDate } = record;
  return {
    id,
    hospitalId,
    alias,
    role,
    status,
    course: course === null ? null : currentCourse(course, joinDate, today),
    joinDate,
  };
}

/** Solo datos de quien llama. */
export async function getMe(db: AppDeps["db"], actor: Actor, now: Date): Promise<MeResponse> {
  const account = await findAccount(db, actor.accountId);
  if (!account) throw new DomainError("Unauthenticated");

  const [memberships, invited] = await Promise.all([
    findMemberships(db, account.id),
    findInvitedHospitals(db, account.email),
  ]);
  const current = memberships.find((m) => m.id === actor.membership?.id);
  const requestable = invited.filter((invitation) => {
    const own = memberships.find((m) => m.hospitalId === invitation.hospitalId);
    return !own || own.status === "rejected";
  });

  return {
    account: { email: account.email },
    membership: current ? toMembershipView(current, madridToday(now)) : null,
    hospital: current
      ? { id: current.hospitalId, name: current.hospitalName, slug: current.hospitalSlug }
      : null,
    memberships: memberships.map(({ hospitalId, hospitalName, role, status }) => ({
      hospitalId,
      hospitalName,
      role,
      status,
    })),
    requestable,
    platformRoles: actor.platformRoles,
  };
}

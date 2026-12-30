// Invitar y retirar desde un curso (RF-CUR-13 a 17).
import {
  countRateHit,
  deleteUnusedAccount,
  ensureAccount,
  findInvitation,
  findMemberByEmail,
  findMemberships,
  insertInvitation,
  isAliasTaken,
  isUniqueViolation,
  lockAccountEmail,
  lockInvitation,
  lockInvitationById,
  recordAudit,
  replaceInvitationCourses,
  updateInvitation,
  uuidv7,
} from "@aeris/db";
import {
  type Actor,
  canInvite,
  courseIdAtJoin,
  DomainError,
  enrollmentConflict,
  type Invite,
  type InvitedCourse,
  type InviteResult,
  madridToday,
} from "@aeris/shared";
import type { AuthDeps } from "../auth/auth.service.js";
import { loadCourse, membershipOf } from "./courses.service.js";
import { sendNotice } from "./invitation-mail.js";
import { rebaseCourses } from "./rebase.js";

export const INVITE_LIMITS = { perActor: 60, windowMs: 3_600_000 } as const;

export async function invite(
  deps: AuthDeps,
  actor: Actor,
  courseId: string,
  input: Invite,
): Promise<InviteResult> {
  const { id: membershipId, hospitalId, isAdmin } = membershipOf(actor);
  const { course } = await loadCourse(deps.db, hospitalId, courseId);
  const { itineraryId } = course;
  const candidate = { itineraryId, courseId, role: input.role };
  if (!canInvite(actor, { admin: false, courses: [candidate] })) {
    throw new DomainError("Forbidden");
  }

  const now = deps.now();
  const hits = await countRateHit(
    deps.db,
    `invite:${membershipId}`,
    now,
    INVITE_LIMITS.windowMs,
  );
  if (hits > INVITE_LIMITS.perActor) throw new DomainError("RateLimited");

  const email = input.email.toLowerCase();
  const today = madridToday(now);
  let result: { invitationId: string; extended: boolean };
  try {
    result = await deps.db.transaction(async (tx) => {
      await lockAccountEmail(tx, email);
      const existing = await lockInvitation(tx, hospitalId, email);
      const member = await findMemberByEmail(tx, hospitalId, email);
      if (member) {
        // A quien no es administrador no se le revela la suspensión.
        if (!isAdmin) throw new DomainError("MemberNeedsAdmin");
        throw new DomainError(member.status === "suspended" ? "MemberSuspended" : "MemberExists");
      }
      if (existing && !isAdmin && existing.createdBy !== membershipId) {
        throw new DomainError("InvitationExists");
      }
      if (await isAliasTaken(tx, hospitalId, input.alias, existing?.id)) {
        throw new DomainError("AliasTaken");
      }

      const { courses } = await loadCourse(tx, hospitalId, courseId);
      const previousDate = existing?.joinDate ?? null;
      const joinDate = input.joinDate ?? previousDate;
      const rows = rebaseCourses(existing?.courses ?? [], previousDate, courses, today);
      if (enrollmentConflict(existing?.isAdmin ?? false, rows, candidate)) {
        throw new DomainError("EnrollmentConflict");
      }
      // Las filas que ya estaban solo se comprueban si cambia la fecha: quien
      // topó en el último curso hace años daría un falso rechazo.
      const dateChanges = input.joinDate !== undefined && input.joinDate !== previousDate;
      const checked: { courseId: string; role: string }[] = [
        candidate,
        ...(dateChanges ? rows : []),
      ];
      const mismatch = checked.some(
        (row) =>
          row.role === "resident" &&
          courseIdAtJoin(row.courseId, joinDate, courses, today) === null,
      );
      if (mismatch) throw new DomainError("CourseMismatch");

      const all: InvitedCourse[] = [...rows, { ...candidate, grantedOn: today }];
      const resident = all.some((row) => row.role === "resident");
      const values = { alias: input.alias, joinDate: resident ? joinDate : null };

      await ensureAccount(tx, email);
      const invitationId = existing?.id ?? uuidv7();
      if (existing) {
        await updateInvitation(tx, hospitalId, invitationId, values);
      } else {
        await insertInvitation(tx, {
          ...values,
          id: invitationId,
          hospitalId,
          email,
          createdBy: membershipId,
        });
      }
      await replaceInvitationCourses(tx, hospitalId, invitationId, all);
      await recordAudit(tx, {
        hospitalId,
        actorAccountId: actor.accountId,
        action: existing ? "invitation.extend" : "invitation.create",
        target: invitationId,
      });
      return { invitationId, extended: existing !== null };
    });
  } catch (error) {
    if (isUniqueViolation(error, "invitation_hospital_id_alias_uq")) {
      throw new DomainError("AliasTaken");
    }
    if (isUniqueViolation(error, "invitation_hospital_id_email_uq")) {
      throw new DomainError("InvitationExists");
    }
    throw error;
  }

  // Fuera de la transacción: un fallo del correo no deshace la invitación.
  const memberships = await findMemberships(deps.db, actor.accountId);
  const hospitalName = memberships.find((m) => m.hospitalId === hospitalId)?.hospitalName ?? "";
  return { ...result, emailSent: await sendNotice(deps, email, hospitalName) };
}

/** Quita de la invitación lo de este curso; sin nada más, la retira. */
export async function withdraw(
  deps: AuthDeps,
  actor: Actor,
  courseId: string,
  invitationId: string,
): Promise<void> {
  const { id: membershipId, hospitalId, isAdmin } = membershipOf(actor);
  const now = deps.now();
  const today = madridToday(now);

  await deps.db.transaction(async (tx) => {
    const { courses } = await loadCourse(tx, hospitalId, courseId);
    const found = await findInvitation(tx, hospitalId, invitationId);
    if (!found) throw new DomainError("NotFound");
    await lockAccountEmail(tx, found.email);
    const invitation = await lockInvitationById(tx, hospitalId, invitationId);
    if (!invitation || (!isAdmin && invitation.createdBy !== membershipId)) {
      throw new DomainError("NotFound");
    }

    const rows = rebaseCourses(invitation.courses, invitation.joinDate, courses, today);
    const inCourse = rows.filter((row) => row.courseId === courseId);
    if (inCourse.length === 0) throw new DomainError("NotFound");
    const removable = inCourse.filter((row) =>
      canInvite(actor, { admin: false, courses: [row] }),
    );
    if (removable.length === 0) throw new DomainError("Forbidden");

    const rest = rows.filter((row) => !removable.includes(row));
    await replaceInvitationCourses(tx, hospitalId, invitationId, rest);
    const audit = { hospitalId, actorAccountId: actor.accountId, target: invitationId };
    const revoked = rest.length === 0 && !invitation.isAdmin;
    const withoutResident = !rest.some((row) => row.role === "resident");
    if (revoked || withoutResident) {
      await updateInvitation(tx, hospitalId, invitationId, {
        ...(revoked ? { revokedAt: now } : {}),
        ...(withoutResident ? { joinDate: null } : {}),
      });
    }
    if (revoked && (await deleteUnusedAccount(tx, invitation.email))) {
      await recordAudit(tx, { ...audit, action: "account.delete" });
    }
    await recordAudit(tx, { ...audit, action: "invitation.withdraw" });
  });
}

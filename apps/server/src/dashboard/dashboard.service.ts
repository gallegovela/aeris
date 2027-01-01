// Paneles de inicio: el hospital sale siempre del actor.
import { hospitalDashboard, listHospitalFigures, tutorDashboard } from "@aeris/db";
import {
  type Actor,
  type AdminDashboard,
  DomainError,
  madridToday,
  type PlatformDashboard,
  sumFigures,
  tutorScope,
  type TutorDashboard,
} from "@aeris/shared";
import { countPendingReview } from "../achievements/achievements.service.js";
import type { AppDeps } from "../app.js";
import { membershipOf, readerOf } from "../courses/courses.service.js";

type Deps = Pick<AppDeps, "db"> & { now: () => Date };

export async function adminDashboard(deps: Deps, actor: Actor): Promise<AdminDashboard> {
  const { hospitalId, asAdmin, membershipId } = readerOf(actor);
  if (!asAdmin) throw new DomainError("Forbidden");
  const activity = await hospitalDashboard(deps.db, hospitalId, madridToday(deps.now()));
  const viewer = { membershipId, asAdmin: true, courseIds: [] };
  return {
    ...activity,
    achievementsToReview: await countPendingReview(deps, hospitalId, viewer),
  };
}

export async function tutorDashboardFor(deps: Deps, actor: Actor): Promise<TutorDashboard> {
  const { id, hospitalId } = membershipOf(actor);
  const { courseIds } = tutorScope(actor);
  const activity = await tutorDashboard(
    deps.db,
    hospitalId,
    { membershipId: id, courseIds },
    madridToday(deps.now()),
  );
  const viewer = { membershipId: id, asAdmin: false, courseIds };
  return {
    ...activity,
    achievementsToReview: await countPendingReview(deps, hospitalId, viewer),
  };
}

export async function platformDashboard(deps: Deps): Promise<PlatformDashboard> {
  const hospitals = await listHospitalFigures(deps.db, madridToday(deps.now()));
  return { hospitals, totals: sumFigures(hospitals.map((h) => h.figures)) };
}

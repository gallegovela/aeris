// Paneles de inicio: el hospital sale siempre del actor.
import { hospitalDashboard, listHospitalFigures, tutorDashboard } from "@aeris/db";
import {
  type Actor,
  type AdminDashboard,
  DomainError,
  madridToday,
  type PlatformDashboard,
  sumFigures,
  trackingSummary,
  tutorScope,
  type TutorDashboard,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { membershipOf, readerOf } from "../courses/courses.service.js";
import { hospitalRows } from "../tracking/tracking.service.js";

type Deps = Pick<AppDeps, "db"> & { now: () => Date };

export async function adminDashboard(deps: Deps, actor: Actor): Promise<AdminDashboard> {
  const { hospitalId, asAdmin } = readerOf(actor);
  if (!asAdmin) throw new DomainError("Forbidden");
  return hospitalDashboard(deps.db, hospitalId, madridToday(deps.now()));
}

export async function tutorDashboardFor(deps: Deps, actor: Actor): Promise<TutorDashboard> {
  const { id, hospitalId } = membershipOf(actor);
  // Los cursos de tutor, aunque quien llama sea también administrador.
  const { courseIds } = tutorScope(actor);
  const activity = await tutorDashboard(
    deps.db,
    hospitalId,
    { membershipId: id, courseIds },
    madridToday(deps.now()),
  );
  return { ...activity, ...trackingSummary(await hospitalRows(deps, hospitalId, courseIds)) };
}

export async function platformDashboard(deps: Deps): Promise<PlatformDashboard> {
  const hospitals = await listHospitalFigures(deps.db, madridToday(deps.now()));
  return { hospitals, totals: sumFigures(hospitals.map((h) => h.figures)) };
}

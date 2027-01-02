// «Mi progreso» y «Seguimiento». El hospital y la membresía salen del actor, las
// respuestas se construyen campo a campo y solo se leen datos agregables.
import {
  countConfirmationsByMembershipModule,
  countQuestions,
  findCourses,
  listModuleRecipients,
  listModuleRecords,
  listTrackedResidents,
  startedModules,
} from "@aeris/db";
import {
  type Actor,
  buildTrackingRows,
  currentCourseId,
  figuresOf,
  filterTracking,
  madridToday,
  type ProgressResponse,
  type TrackedResident,
  trackingOptions,
  type TrackingQuery,
  type TrackingResponse,
  type TrackingRow,
  tutorScope,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { membershipOf, readerOf } from "../courses/courses.service.js";
import { byModule, listAccessibleModules } from "../modules/modules.service.js";

export type TrackingDeps = Pick<AppDeps, "db"> & { now: () => Date };

/** El avance propio en todos los módulos asignados; vacío para quien no es residente. */
export async function myProgress(deps: TrackingDeps, actor: Actor): Promise<ProgressResponse> {
  const { id, hospitalId, enrollments } = membershipOf(actor);
  const today = madridToday(deps.now());
  const started = await startedModules(deps.db, hospitalId, id);
  const entries = await listAccessibleModules(deps.db, actor, started);
  const totals = await countQuestions(deps.db, hospitalId);
  const courses = await findCourses(deps.db, hospitalId);

  const rows = entries
    .filter(({ access }) => access.asResident)
    .map(({ record }) => {
      const mine = enrollments.find(
        (e) => e.role === "resident" && e.itineraryId === record.itineraryId,
      );
      const { startDate, dueDate } = record;
      return {
        moduleId: record.id,
        moduleName: record.name,
        itineraryName: record.itineraryName,
        courseName: courses.find((course) => course.id === mine?.courseId)?.name ?? "",
        startDate,
        dueDate,
        ...figuresOf({
          done: started.get(record.id) ?? 0,
          total: totals.get(record.id) ?? 0,
          startDate,
          dueDate,
          today,
        }),
      };
    });
  return { rows };
}

/** Las filas del hospital, limitadas a `courseIds` salvo `null`. Consultas fijas. */
export async function hospitalRows(
  deps: TrackingDeps,
  hospitalId: string,
  courseIds: readonly string[] | null,
): Promise<TrackingRow[]> {
  const today = madridToday(deps.now());
  const records = await listModuleRecords(deps.db, hospitalId);
  const recipients = byModule(await listModuleRecipients(deps.db, hospitalId));
  const totals = await countQuestions(deps.db, hospitalId);
  const courses = await findCourses(deps.db, hospitalId);
  const enrollments = await listTrackedResidents(deps.db, hospitalId);
  const counts = await countConfirmationsByMembershipModule(deps.db, hospitalId);

  const residents = new Map<
    string,
    TrackedResident & { courses: TrackedResident["courses"][number][] }
  >();
  for (const { membershipId, alias, courseId, joinDate } of enrollments) {
    const current = currentCourseId(courseId, joinDate, courses, today);
    const course = courses.find((item) => item.id === current);
    if (!course) continue;
    const resident = residents.get(membershipId) ?? { membershipId, alias, courses: [] };
    resident.courses.push({
      itineraryId: course.itineraryId,
      courseId: course.id,
      courseName: course.name,
    });
    residents.set(membershipId, resident);
  }

  return buildTrackingRows({
    modules: records.map((record) => ({
      ...record,
      courseIds: recipients.get(record.id)?.courseIds ?? [],
      residentIds: recipients.get(record.id)?.residentIds ?? [],
      total: totals.get(record.id) ?? 0,
    })),
    residents: [...residents.values()],
    counts,
    courseIds,
    today,
  });
}

/** El administrador y la consulta de plataforma ven todo; el tutor, sus cursos. */
export async function getTracking(
  deps: TrackingDeps,
  actor: Actor,
  query: TrackingQuery,
): Promise<TrackingResponse> {
  const { hospitalId, asAdmin } = readerOf(actor);
  const courseIds = asAdmin ? null : tutorScope(actor).courseIds;
  const rows = await hospitalRows(deps, hospitalId, courseIds);
  return { rows: filterTracking(rows, query), ...trackingOptions(rows) };
}

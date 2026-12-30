// Rebase de una invitación: lo mismo que concede, expresado a día de hoy.
import { type CourseRef, type InvitedCourse, invitedCourseId } from "@aeris/shared";

export function rebaseCourses(
  items: readonly InvitedCourse[],
  joinDate: string | null,
  courses: readonly CourseRef[],
  today: string,
): InvitedCourse[] {
  return items.map((item) => ({
    ...item,
    courseId: invitedCourseId(item, joinDate, courses, today),
    grantedOn: today,
  }));
}

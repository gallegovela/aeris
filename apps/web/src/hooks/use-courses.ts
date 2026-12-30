import type { CoursesResponse } from "@aeris/shared";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";

/** La clave lleva la membresía: no se mezclan cuentas ni hospitales. */
export function useCourses(membershipId: string) {
  return useQuery({
    queryKey: ["courses", membershipId],
    queryFn: () => apiFetch<CoursesResponse>("/api/courses"),
    retry: false,
  });
}

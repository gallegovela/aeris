import type { CoursesResponse } from "@aeris/shared";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";

/** `scope` (`cacheScope`): no se mezclan cuentas ni hospitales. */
export function useCourses(scope: string) {
  return useQuery({
    queryKey: ["courses", scope],
    queryFn: () => apiFetch<CoursesResponse>("/api/courses"),
    retry: false,
  });
}

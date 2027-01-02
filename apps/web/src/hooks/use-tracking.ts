import type { ProgressResponse, TrackingResponse } from "@aeris/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";

export type TrackingFilters = { moduleId: string; membershipId: string; onlyBehind: boolean };

export function useProgress(scope: string) {
  return useQuery({
    queryKey: ["progress", scope],
    queryFn: () => apiFetch<ProgressResponse>("/api/progress"),
    retry: false,
  });
}

/** Un filtro vacío no viaja. */
export function useTracking(scope: string, filters: TrackingFilters) {
  return useQuery({
    queryKey: ["tracking", scope, filters],
    queryFn: () => {
      const query = new URLSearchParams();
      if (filters.moduleId) query.set("moduleId", filters.moduleId);
      if (filters.membershipId) query.set("membershipId", filters.membershipId);
      if (filters.onlyBehind) query.set("onlyBehind", "true");
      const search = query.toString();
      return apiFetch<TrackingResponse>(`/api/tracking${search ? `?${search}` : ""}`);
    },
    placeholderData: keepPreviousData,
    retry: false,
  });
}

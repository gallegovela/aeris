import type { AdminDashboard, PlatformDashboard, TutorDashboard } from "@aeris/shared";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";

function useDashboard<T>(panel: "admin" | "tutor" | "platform", scope: string) {
  return useQuery({
    queryKey: ["dashboard", panel, scope],
    queryFn: () => apiFetch<T>(`/api/dashboard/${panel}`),
    retry: false,
    staleTime: 0,
  });
}

export const useAdminDashboard = (scope: string) => useDashboard<AdminDashboard>("admin", scope);
export const useTutorDashboard = (scope: string) => useDashboard<TutorDashboard>("tutor", scope);
export const usePlatformDashboard = (scope: string) =>
  useDashboard<PlatformDashboard>("platform", scope);

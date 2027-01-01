import type { CaseDetail, CaseList, CaseStaffList, CaseView } from "@aeris/shared";
import { type QueryClient, useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";
import { useMe } from "./use-me";

const CASES_KEY = ["cases"];

/** La clave lleva la membresía (o el hospital consultado): no se mezclan. */
function useScope() {
  const { data } = useMe();
  return { ready: Boolean(data), scope: data?.membership?.id ?? data?.hospital?.id };
}

export function useStaffCases(moduleId: string) {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...CASES_KEY, scope, "staff-list", moduleId],
    queryFn: () =>
      apiFetch<CaseStaffList>(`/api/modules/${encodeURIComponent(moduleId)}/cases/manage`),
    enabled: ready,
    retry: false,
  });
}

/** `null`: no se pide nada (caso nuevo). */
export function useStaffCase(id: string | null) {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...CASES_KEY, scope, "staff-detail", id],
    queryFn: () => apiFetch<CaseDetail>(`/api/cases/${encodeURIComponent(id ?? "")}/manage`),
    enabled: ready && id !== null,
    retry: false,
  });
}

export function useCases(moduleId: string) {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...CASES_KEY, scope, "list", moduleId],
    queryFn: () => apiFetch<CaseList>(`/api/modules/${encodeURIComponent(moduleId)}/cases`),
    enabled: ready,
    retry: false,
  });
}

export function useCase(id: string) {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...CASES_KEY, scope, "detail", id],
    queryFn: () => apiFetch<CaseView>(`/api/cases/${encodeURIComponent(id)}`),
    enabled: ready,
    retry: false,
  });
}

/** Tras guardar o decidir. */
export async function invalidateCases(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: CASES_KEY });
}

import type {
  LibraryResponse,
  ModuleDetail,
  ModuleOptions,
  ModulesResponse,
} from "@aeris/shared";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";
import { useMe } from "./use-me";

export const MODULES_KEY = ["modules"];

/** La clave lleva la membresía (o el hospital consultado): no se mezclan. */
function useScope() {
  const { data } = useMe();
  return { ready: Boolean(data), scope: data?.membership?.id ?? data?.hospital?.id };
}

export function useModules() {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...MODULES_KEY, scope, "list"],
    queryFn: () => apiFetch<ModulesResponse>("/api/modules"),
    enabled: ready,
    retry: false,
  });
}

/** Bajo `MODULES_KEY`: guardar un módulo la refresca. */
export function useLibrary() {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...MODULES_KEY, scope, "library"],
    queryFn: () => apiFetch<LibraryResponse>("/api/library"),
    enabled: ready,
    retry: false,
  });
}

/** `null`: no se pide nada (módulo nuevo). */
export function useModule(id: string | null) {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...MODULES_KEY, scope, "detail", id],
    queryFn: () => apiFetch<ModuleDetail>(`/api/modules/${encodeURIComponent(id ?? "")}`),
    enabled: ready && id !== null,
    retry: false,
  });
}

export function useModuleOptions(enabled: boolean) {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...MODULES_KEY, scope, "options"],
    queryFn: () => apiFetch<ModuleOptions>("/api/module-options"),
    enabled: ready && enabled,
    retry: false,
  });
}

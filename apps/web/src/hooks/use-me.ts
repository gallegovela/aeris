import type { MeResponse } from "@aeris/shared";
import { useQuery } from "@tanstack/react-query";
import { ApiError, apiFetch } from "../lib/api";

export const ME_KEY = ["me"];

/** `null` sin sesión. */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async (): Promise<MeResponse | null> => {
      try {
        return await apiFetch<MeResponse>("/api/me");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    retry: false,
  });
}

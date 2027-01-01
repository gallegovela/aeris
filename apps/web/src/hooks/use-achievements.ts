import type { AchievementReviewList, AchievementSummary, MyAchievements } from "@aeris/shared";
import { type QueryClient, useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";
import { useMe } from "./use-me";

const ACHIEVEMENTS_KEY = ["achievements"];

/** La clave lleva la membresía (o el hospital consultado): no se mezclan. */
function useScope() {
  const { data } = useMe();
  return { ready: Boolean(data), scope: data?.membership?.id ?? data?.hospital?.id };
}

const query = (year: number | undefined) => (year === undefined ? "" : `?year=${year}`);

function useAchievementQuery<T>(key: readonly unknown[], path: string) {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...ACHIEVEMENTS_KEY, scope, ...key],
    queryFn: () => apiFetch<T>(path),
    enabled: ready,
    retry: false,
    staleTime: 0,
  });
}

/** Sin año: el actual, que decide el servidor. */
export const useMyAchievements = (year: number | undefined) =>
  useAchievementQuery<MyAchievements>(["mine", year], `/api/achievements${query(year)}`);

export const useAchievementSummary = () =>
  useAchievementQuery<AchievementSummary>(["summary"], "/api/achievements/summary");

export const useReviewList = (year: number | undefined) =>
  useAchievementQuery<AchievementReviewList>(
    ["review", year],
    `/api/achievements/review${query(year)}`,
  );

/** Tras registrar, corregir, borrar o revisar; las cifras de Inicio cambian. */
export async function invalidateAchievements(client: QueryClient): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: ACHIEVEMENTS_KEY }),
    client.invalidateQueries({ queryKey: ["dashboard"] }),
  ]);
}

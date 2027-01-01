import type { QuestionDetail, QuestionList } from "@aeris/shared";
import { type QueryClient, useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";
import { MODULES_KEY } from "./use-modules";
import { useMe } from "./use-me";

export const QUESTIONS_KEY = ["questions"];

/** La clave lleva la membresía (o el hospital consultado): no se mezclan. */
function useScope() {
  const { data } = useMe();
  return { ready: Boolean(data), scope: data?.membership?.id ?? data?.hospital?.id };
}

export function useBank(moduleId: string) {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...QUESTIONS_KEY, scope, "bank", moduleId],
    queryFn: () =>
      apiFetch<QuestionList>(`/api/modules/${encodeURIComponent(moduleId)}/questions`),
    enabled: ready,
    retry: false,
  });
}

/** `null`: no se pide nada (pregunta nueva). */
export function useQuestion(id: string | null) {
  const { ready, scope } = useScope();
  return useQuery({
    queryKey: [...QUESTIONS_KEY, scope, "detail", id],
    queryFn: () => apiFetch<QuestionDetail>(`/api/questions/${encodeURIComponent(id ?? "")}`),
    enabled: ready && id !== null,
    retry: false,
  });
}

/** Tras escribir: cambian el banco y el recuento de los módulos. */
export async function invalidateQuestions(client: QueryClient): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: QUESTIONS_KEY }),
    client.invalidateQueries({ queryKey: MODULES_KEY }),
  ]);
}

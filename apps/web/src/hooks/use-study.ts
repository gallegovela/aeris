// Consultas y escrituras del estudio guiado.
import type {
  ConfirmInput,
  ConfirmResult,
  MarksInput,
  StudyQuestion,
  StudyState,
} from "@aeris/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiFetch, postJson, putJson } from "../lib/api";
import { useMe } from "./use-me";
import { MODULES_KEY } from "./use-modules";

const base = (moduleId: string) => `/api/study/${encodeURIComponent(moduleId)}`;
const questionPath = (moduleId: string, questionId: string) =>
  `${base(moduleId)}/questions/${encodeURIComponent(questionId)}`;

/** Las claves llevan la membresía: el estudio de una persona no se mezcla con otro. */
function useKeys(moduleId: string) {
  const { data } = useMe();
  const membershipId = data?.membership?.id;
  const root = ["study", membershipId, moduleId];
  return {
    ready: Boolean(data),
    state: [...root, "state"],
    question: (questionId: string | null) => [...root, "question", questionId],
    // Las tres escrituras salen de una en una y en orden: un salto hecho con la
    // confirmación en curso guarda el cursor después que ella.
    scope: { id: `study:${membershipId}:${moduleId}` },
  };
}

export function useStudy(moduleId: string) {
  const keys = useKeys(moduleId);
  return useQuery({
    queryKey: keys.state,
    queryFn: () => apiFetch<StudyState>(base(moduleId)),
    enabled: keys.ready,
    retry: false,
  });
}

export function useStudyQuestion(moduleId: string, questionId: string | null) {
  const keys = useKeys(moduleId);
  return useQuery({
    queryKey: keys.question(questionId),
    queryFn: () => apiFetch<StudyQuestion>(questionPath(moduleId, questionId ?? "")),
    enabled: keys.ready && questionId !== null,
    retry: false,
  });
}

export function useConfirm(moduleId: string) {
  const keys = useKeys(moduleId);
  const client = useQueryClient();
  return useMutation({
    scope: keys.scope,
    mutationFn: ({ questionId, ...input }: ConfirmInput & { questionId: string }) =>
      postJson<ConfirmResult>(`${questionPath(moduleId, questionId)}/confirm`, input),
    onSuccess: ({ question }) => {
      client.setQueryData(keys.question(question.questionId), question);
      void client.invalidateQueries({ queryKey: keys.state });
      void client.invalidateQueries({ queryKey: MODULES_KEY });
    },
    onError: (error, { questionId }) => {
      if (error instanceof ApiError && error.code === "QuestionChanged") {
        void client.invalidateQueries({ queryKey: keys.question(questionId) });
      }
    },
  });
}

export function useSaveCursor(moduleId: string) {
  const keys = useKeys(moduleId);
  return useMutation({
    scope: keys.scope,
    mutationFn: (questionId: string) => putJson(`${base(moduleId)}/cursor`, { questionId }),
  });
}

export function useSaveMarks(moduleId: string) {
  const keys = useKeys(moduleId);
  const client = useQueryClient();
  return useMutation({
    scope: keys.scope,
    mutationFn: ({ questionId, ...marks }: MarksInput & { questionId: string }) =>
      putJson(`${questionPath(moduleId, questionId)}/marks`, marks),
    // Devuelve la promesa: sigue pendiente hasta tener las marcas nuevas.
    onSuccess: () => client.invalidateQueries({ queryKey: keys.state }),
  });
}

// Consultas y escrituras de los simulacros. La caché de un intento solo contiene lo
// que el servidor ha aceptado.
import type {
  Attempt,
  AttemptConfig,
  AttemptSetup,
  AttemptsResponse,
  Letter,
} from "@aeris/shared";
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ApiError, apiFetch, postJson, putJson } from "../lib/api";
import { useMe } from "./use-me";

/** El intento con la hora límite del reloj del navegador. */
export type ClientAttempt = Attempt & { deadlineMs: number | null };

export function toClientAttempt(attempt: Attempt, now: number): ClientAttempt {
  const { remainingSeconds } = attempt;
  return {
    ...attempt,
    deadlineMs: remainingSeconds === null ? null : now + remainingSeconds * 1000,
  };
}

const attemptPath = (id: string) => `/api/attempts/${encodeURIComponent(id)}`;
const modulePath = (moduleId: string) => `/api/modules/${encodeURIComponent(moduleId)}/attempts`;

/** Las claves llevan la membresía: los intentos de una persona no se mezclan con otros. */
function useKeys() {
  const { data } = useMe();
  const membershipId = data?.membership?.id;
  const root = ["attempts", membershipId];
  return {
    ready: Boolean(data),
    list: [...root, "list"],
    setup: (moduleId: string) => [...root, "setup", moduleId],
    attempt: (id: string) => [...root, "attempt", id],
    save: (id: string) => [...root, id, "save"],
    // Guardar y entregar salen de una en una y en orden.
    scope: (id: string) => ({ id: `attempt:${membershipId}:${id}` }),
  };
}

export function useAttemptSetup(moduleId: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.setup(moduleId),
    queryFn: () => apiFetch<AttemptSetup>(`${modulePath(moduleId)}/setup`),
    enabled: keys.ready,
    retry: false,
    refetchOnMount: "always",
  });
}

export function useCreateAttempt(moduleId: string) {
  const keys = useKeys();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (config: AttemptConfig) => postJson<Attempt>(modulePath(moduleId), config),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.list });
    },
  });
}

export function useAttempts() {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.list,
    queryFn: () => apiFetch<AttemptsResponse>("/api/attempts"),
    enabled: keys.ready,
    retry: false,
    refetchOnMount: "always",
  });
}

export function useAttempt(id: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.attempt(id),
    queryFn: async () => toClientAttempt(await apiFetch<Attempt>(attemptPath(id)), Date.now()),
    enabled: keys.ready,
    retry: false,
    refetchOnMount: "always",
  });
}

export type Selection = { itemId: string; position: number; selected: Letter | null };
export type SaveError = { itemId: string; position: number; message: string };

export function useSaveSelection(id: string) {
  const keys = useKeys();
  const client = useQueryClient();
  const mutationKey = keys.save(id);
  const queryKey = keys.attempt(id);
  const needsReload = useRef(false);
  const [errors, setErrors] = useState<SaveError[]>([]);

  /** Una lectura en curso podría traer lo anterior: se cancela y se repite al final. */
  async function cancelReads() {
    if (client.isFetching({ queryKey }) > 0) needsReload.current = true;
    await client.cancelQueries({ queryKey });
  }

  const mutation = useMutation({
    mutationKey,
    scope: keys.scope(id),
    // Sin red falla enseguida en lugar de quedar en pausa.
    networkMode: "always",
    mutationFn: ({ itemId, selected }: Selection) =>
      putJson(`${attemptPath(id)}/items/${encodeURIComponent(itemId)}`, { selected }),
    onMutate: async ({ itemId }) => {
      setErrors((now) => now.filter((error) => error.itemId !== itemId));
      await cancelReads();
    },
    onSuccess: async (_result, { itemId, selected }) => {
      await cancelReads();
      client.setQueryData<ClientAttempt>(
        queryKey,
        (attempt) =>
          attempt && {
            ...attempt,
            items: attempt.items.map((item) =>
              item.itemId === itemId ? { ...item, selected } : item,
            ),
          },
      );
    },
    onError: (error, { itemId, position }) => {
      const lead = `No se ha guardado la respuesta de la pregunta ${position}.`;
      const message = error instanceof ApiError ? `${lead} ${error.message}` : lead;
      setErrors((now) => [...now, { itemId, position, message }]);
      needsReload.current = true;
    },
    onSettled: () => {
      if (!needsReload.current || client.isMutating({ mutationKey }) !== 1) return;
      needsReload.current = false;
      // Sin devolver la promesa: el siguiente guardado no espera a la recarga.
      void client.invalidateQueries({ queryKey });
    },
  });

  const queued = useMutationState({
    filters: { mutationKey, status: "pending" },
    select: (entry) => entry.state.variables as Selection,
  });

  return {
    save: mutation.mutate,
    errors,
    /** Lo último en curso o en cola de cada ítem. */
    pending: new Map(queued.map((selection) => [selection.itemId, selection.selected])),
  };
}

export function useSubmitAttempt(id: string) {
  const keys = useKeys();
  const client = useQueryClient();
  const queryKey = keys.attempt(id);
  return useMutation({
    scope: keys.scope(id),
    networkMode: "always",
    mutationFn: () => postJson<Attempt>(`${attemptPath(id)}/submit`),
    onSuccess: async (attempt) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, toClientAttempt(attempt, Date.now()));
      void client.invalidateQueries({ queryKey: keys.list });
    },
  });
}

/**
 * Segundos hasta la hora límite, repintados cada segundo. Al llegar a 0 pide el
 * intento una vez por cada hora límite: el servidor lo cierra.
 */
export function useCountdown(id: string, deadlineMs: number | null): number | null {
  const keys = useKeys();
  const client = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const expired = useRef<number | null>(null);
  const remaining =
    deadlineMs === null ? null : Math.max(0, Math.ceil((deadlineMs - now) / 1000));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (remaining !== 0 || expired.current === deadlineMs) return;
    expired.current = deadlineMs;
    void client.invalidateQueries({ queryKey: keys.attempt(id) });
  });

  return remaining;
}

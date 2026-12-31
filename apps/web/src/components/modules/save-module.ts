// Guardar y publicar en llamadas separadas, contando qué ha quedado hecho si
// falla una.
import type { CreateModule, UpdateModule } from "@aeris/shared";
// Ruta relativa: Vitest no resuelve el alias `@/`.
import { postJson, putJson } from "../../lib/api";

export type SaveModuleArgs = {
  id: string | null;
  wasPublished: boolean;
  publish: boolean;
  /** `CreateModule` solo si `id === null`. */
  input: CreateModule | UpdateModule;
};

export type SaveModuleResult =
  | { ok: true; id: string }
  | {
      ok: false;
      id: string | null;
      wasPublished: boolean;
      notice: string | null;
      message: string;
    };

export type SaveModuleApi = {
  post<T = void>(path: string, body?: unknown): Promise<T>;
  put(path: string, body: unknown): Promise<void>;
};

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function saveModule(
  args: SaveModuleArgs,
  api: SaveModuleApi = { post: postJson, put: putJson },
): Promise<SaveModuleResult> {
  const { wasPublished, publish, input } = args;
  let { id } = args;
  let unpublished = false;

  if (id && wasPublished && !publish) {
    try {
      await api.post(`/api/modules/${id}/unpublish`);
      unpublished = true;
    } catch (error) {
      return { ok: false, id, wasPublished: true, notice: null, message: messageOf(error) };
    }
  }

  try {
    if (id) await api.put(`/api/modules/${id}`, input);
    else id = (await api.post<{ id: string }>("/api/modules", input)).id;
  } catch (error) {
    return {
      ok: false,
      id,
      wasPublished: unpublished ? false : wasPublished,
      notice: unpublished
        ? "El módulo se ha despublicado, pero no se han guardado los cambios."
        : null,
      message: messageOf(error),
    };
  }

  if (publish && !wasPublished) {
    try {
      await api.post(`/api/modules/${id}/publish`);
    } catch (error) {
      return {
        ok: false,
        id,
        wasPublished: false,
        notice: "Los cambios se han guardado, pero no se ha publicado.",
        message: messageOf(error),
      };
    }
  }

  return { ok: true, id };
}

// Cliente de la API: mismo origen y JSON.
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  // Con `FormData` la cabecera, con su separador, la pone el navegador.
  if (init?.body !== undefined && !(init.body instanceof FormData)) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(path, { ...init, headers });
  const text = await response.text();

  if (!response.ok) {
    let body: { error?: string; message?: string } = {};
    try {
      body = JSON.parse(text) as typeof body;
    } catch {
      // Respuesta sin JSON, p. ej. del proxy.
    }
    throw new ApiError(
      response.status,
      body.error ?? "Unknown",
      body.message ?? "No se ha podido completar la operación. Inténtalo de nuevo.",
    );
  }
  return (text === "" ? undefined : JSON.parse(text)) as T;
}

const sendJson = <T>(method: string, path: string, body?: unknown) =>
  apiFetch<T>(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

export const postJson = <T = void>(path: string, body?: unknown) =>
  sendJson<T>("POST", path, body);
export const putJson = <T = void>(path: string, body: unknown) => sendJson<T>("PUT", path, body);
export const patchJson = <T = void>(path: string, body: unknown) =>
  sendJson<T>("PATCH", path, body);
export const deleteJson = <T = void>(path: string) => sendJson<T>("DELETE", path);

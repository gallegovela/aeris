// La aplicación con actores de prueba y ficheros sobre el almacén en memoria.
import type { Actor } from "@aeris/shared";
import { createApp } from "../../src/app.js";
import type { ImageReadPolicies } from "../../src/files/read-policies.js";
import { testResolver } from "./actors.js";
import { uploadForm } from "./files.js";
import type { Fixture } from "./fixtures.js";

export const TEST_KEY = Buffer.alloc(32, 1);

export function filesApp(
  f: Fixture,
  options: { actors?: Record<string, Actor>; policies?: ImageReadPolicies } = {},
) {
  const app = createApp({
    db: f.db,
    checkDb: async () => true,
    checkStorage: async () => true,
    resolveActor: testResolver({ ...f.actors, owner: f.owner, ...options.actors }),
    mailer: { sendMagicLink: async () => ({}), sendInvitation: async () => ({}) },
    appUrl: "http://localhost:3000",
    files: { storage: f.storage, encryptionKey: TEST_KEY, imageReadPolicies: options.policies },
  });

  async function send(who: string, path: string, body: FormData) {
    const response = await app.request(path, {
      method: "POST",
      headers: { "x-test-actor": who },
      body,
    });
    const json = (await response.json()) as { id?: string; error?: string; mime?: string };
    return { status: response.status, body: json };
  }

  return {
    app,
    uploadImage: (who: string, data: Buffer, purpose = "question_image", name?: string) =>
      send(who, "/api/files/images", uploadForm(data, { purpose }, name)),
    uploadProof: (who: string, data: Buffer) =>
      send(who, "/api/files/proofs", uploadForm(data, {}, "justificante.pdf")),
    read: async (who: string, id: string) =>
      app.request(`/api/files/${id}`, { headers: { "x-test-actor": who } }),
  };
}

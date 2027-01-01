// Ficheros: subida, lectura protegida y borrado. El hospital sale siempre del actor.
import {
  deleteFileRow,
  findCourses,
  findEnrollments,
  findFile,
  type FileRecord,
  insertFile,
  uuidv7,
} from "@aeris/db";
import {
  type Actor,
  can,
  DomainError,
  type FilePurpose,
  type FileRef,
  IMAGE_INPUT_MAX_BYTES,
  type ImagePurpose,
  madridToday,
  PROOF_MAX_BYTES,
  readScope,
  type ReadScope,
  resolveEnrollments,
  rolesOf,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { logger } from "../logger.js";
import { decrypt, encrypt } from "./crypto.js";
import { type ImageMime, processImage } from "./image.js";
import type { ImageReadPolicies } from "./read-policies.js";
import { detectType } from "./sniff.js";
import type { FileStorage } from "./storage.js";

export interface FilesDeps {
  db: AppDeps["db"];
  storage: FileStorage;
  encryptionKey: Buffer | null;
  imageReadPolicies: ImageReadPolicies;
  now: () => Date;
}

type Membership = NonNullable<Actor["membership"]>;

function uploaderOf(actor: Actor): Membership {
  if (!actor.membership) throw new DomainError("Forbidden");
  return actor.membership;
}

async function store(
  deps: FilesDeps,
  membership: Membership,
  content: { purpose: FilePurpose; data: Buffer; mime: FileRef["mime"]; key: Buffer | null },
): Promise<FileRef> {
  const { purpose, data, mime, key } = content;
  const id = uuidv7();
  const { hospitalId } = membership;
  const storageKey = `${hospitalId}/${id}`;

  await deps.storage.put(
    storageKey,
    key ? encrypt(data, key, storageKey) : data,
    key ? "application/octet-stream" : mime,
  );
  try {
    await insertFile(deps.db, {
      id,
      hospitalId,
      ownerMembershipId: membership.id,
      purpose,
      mime,
      bytes: data.length,
      storageKey,
      encrypted: key !== null,
    });
  } catch (error) {
    // Mejor esfuerzo: el error que importa es el de la base de datos.
    await deps.storage.remove(storageKey).catch(() => undefined);
    throw error;
  }
  return { id, mime, bytes: data.length };
}

export async function uploadImage(
  deps: FilesDeps,
  actor: Actor,
  purpose: ImagePurpose,
  input: Buffer,
): Promise<FileRef> {
  const membership = uploaderOf(actor);
  if (input.length > IMAGE_INPUT_MAX_BYTES) throw new DomainError("TooLarge");
  const type = await detectType(input);
  if (type !== "jpeg" && type !== "png" && type !== "webp") {
    throw new DomainError("UnsupportedType");
  }
  const { data, mime } = await processImage(input);
  return store(deps, membership, { purpose, data, mime, key: null });
}

export async function uploadProof(deps: FilesDeps, actor: Actor, input: Buffer): Promise<FileRef> {
  const membership = uploaderOf(actor);
  const key = deps.encryptionKey;
  if (!key) throw new DomainError("FileEncryptionUnavailable");
  if (input.length > PROOF_MAX_BYTES) throw new DomainError("TooLarge");

  const type = await detectType(input);
  if (type === "dicom" || type === "unknown") throw new DomainError("UnsupportedType");
  // El PDF se guarda tal cual; las imágenes pierden sus metadatos.
  const content: { data: Buffer; mime: ImageMime | "application/pdf" } =
    type === "pdf" ? { data: input, mime: "application/pdf" } : await processImage(input);

  return store(deps, membership, {
    purpose: "achievement_proof",
    data: content.data,
    mime: content.mime,
    key,
  });
}

/** Los cursos ACTUALES como residente. */
async function residentCourseIds(
  deps: FilesDeps,
  hospitalId: string,
  membershipId: string,
): Promise<string[]> {
  const stored = await findEnrollments(deps.db, hospitalId, membershipId);
  const courses = await findCourses(deps.db, hospitalId);
  return resolveEnrollments(stored, courses, madridToday(deps.now()))
    .filter((e) => e.role === "resident")
    .map((e) => e.courseId);
}

async function mayRead(
  deps: FilesDeps,
  actor: Actor,
  scope: ReadScope,
  file: FileRecord,
): Promise<boolean> {
  const { hospitalId } = scope;
  if (file.purpose === "achievement_proof") {
    const { ownerMembershipId } = file;
    if (ownerMembershipId === scope.membershipId) return true;
    const courseIds = await residentCourseIds(deps, hospitalId, ownerMembershipId);
    return can(actor, "achievement.read", { hospitalId, ownerMembershipId, courseIds });
  }
  if (scope.asAdmin) return true;
  if (actor.membership && rolesOf(actor.membership).includes("tutor")) return true;
  const policy = deps.imageReadPolicies[file.purpose];
  if (!policy) return false;
  return policy({ db: deps.db, actor, hospitalId, fileId: file.id, now: deps.now() });
}

export async function readFile(
  deps: FilesDeps,
  actor: Actor,
  id: string,
): Promise<{ data: Buffer; mime: string }> {
  const scope = readScope(actor);
  if (!scope) throw new DomainError("NotFound");
  const file = await findFile(deps.db, scope.hospitalId, id);
  if (!file || !(await mayRead(deps, actor, scope, file))) throw new DomainError("NotFound");

  // Solo tras autorizar: quien no tiene permiso recibe 404, no 503.
  const key = file.encrypted ? deps.encryptionKey : null;
  if (file.encrypted && !key) throw new DomainError("FileEncryptionUnavailable");

  const failed = () => logger.error({ event: "files.read_failed", fileId: file.id });
  let stored: Buffer;
  try {
    stored = await deps.storage.get(file.storageKey);
  } catch (error) {
    failed();
    throw error;
  }
  if (!key) return { data: stored, mime: file.mime };
  try {
    return { data: decrypt(stored, key, file.storageKey), mime: file.mime };
  } catch {
    failed();
    throw new DomainError("FileEncryptionUnavailable");
  }
}

/** Para otras piezas; no tiene ruta. La fila va primero: una clave ajena la protege. */
export async function deleteFile(
  deps: FilesDeps,
  hospitalId: string,
  id: string,
): Promise<"deleted" | "missing" | "in_use"> {
  const row = await deleteFileRow(deps.db, hospitalId, id);
  if (row.result === "deleted") await deps.storage.remove(row.storageKey);
  return row.result;
}

export type UsableFileInput = { hospitalId: string; fileId: string } & (
  | { purpose: ImagePurpose; ownerMembershipId?: never }
  // Obligatorio: nadie enlaza el justificante de otro.
  | { purpose: "achievement_proof"; ownerMembershipId: string }
);

/** Antes de enlazar un fichero a un contenido. */
export async function assertUsableFile(db: AppDeps["db"], input: UsableFileInput): Promise<void> {
  const file = await findFile(db, input.hospitalId, input.fileId);
  if (
    !file ||
    file.purpose !== input.purpose ||
    (input.purpose === "achievement_proof" && file.ownerMembershipId !== input.ownerMembershipId)
  ) {
    throw new DomainError("NotFound");
  }
}

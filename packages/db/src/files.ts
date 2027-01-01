// Metadatos de los ficheros. Todo filtrado por `hospital_id`.
import type { FilePurpose } from "@aeris/shared";
import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "./hospitals.js";
import { file } from "./schema/core.js";

type Db = NodePgDatabase | Tx;

export type FileRecord = {
  id: string;
  hospitalId: string;
  ownerMembershipId: string;
  purpose: FilePurpose;
  mime: string;
  bytes: number;
  storageKey: string;
  encrypted: boolean;
};

const byId = (hospitalId: string, id: string) =>
  and(eq(file.hospitalId, hospitalId), eq(file.id, id));

export async function insertFile(db: Db, record: FileRecord): Promise<void> {
  await db.insert(file).values(record);
}

export async function findFile(db: Db, hospitalId: string, id: string): Promise<FileRecord | null> {
  const [row] = await db
    .select({
      id: file.id,
      hospitalId: file.hospitalId,
      ownerMembershipId: file.ownerMembershipId,
      purpose: file.purpose,
      mime: file.mime,
      bytes: file.bytes,
      storageKey: file.storageKey,
      encrypted: file.encrypted,
    })
    .from(file)
    .where(byId(hospitalId, id));
  // Los valores de `purpose` los garantiza la restricción de la tabla.
  return row ? (row as FileRecord) : null;
}

const isForeignKeyViolation = (error: unknown): boolean =>
  typeof error === "object" && error !== null && (error as { code?: unknown }).code === "23503";

/** Una clave ajena protege la fila mientras algún contenido la use. */
export async function deleteFileRow(
  db: Db,
  hospitalId: string,
  id: string,
): Promise<{ result: "deleted"; storageKey: string } | { result: "missing" | "in_use" }> {
  try {
    const [row] = await db
      .delete(file)
      .where(byId(hospitalId, id))
      .returning({ storageKey: file.storageKey });
    return row ? { result: "deleted", storageKey: row.storageKey } : { result: "missing" };
  } catch (error) {
    // Directo o envuelto por Drizzle en `cause`.
    if (isForeignKeyViolation(error) || (error instanceof Error && isForeignKeyViolation(error.cause))) {
      return { result: "in_use" };
    }
    throw error;
  }
}

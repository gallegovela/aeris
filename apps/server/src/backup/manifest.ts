import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { z } from "zod";

export const Manifest = z.object({
  version: z.literal(1),
  createdAt: z.string(),
  schema: z.string(),
  pgDumpMajor: z.number().int(),
  db: z.object({ sha256: z.string() }),
  files: z.object({
    sha256: z.string(),
    /** Claves completas del bucket. */
    objects: z.array(z.string()),
  }),
  /** Filas por tabla del esquema. */
  counts: z.record(z.string(), z.number().int()),
});

export type Manifest = z.infer<typeof Manifest>;

export async function sha256File(path: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  return hash.digest("hex");
}

// Lecturas de la Biblioteca: la bibliografía de los módulos ya autorizados.
import { and, asc, eq, inArray } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "./hospitals.js";
import { moduleLink } from "./schema/content.js";

export type BibliographyRow = {
  moduleId: string;
  title: string;
  source: string | null;
  url: string;
};

/**
 * `hospital_id`, `kind = 'bibliography'` y `module_id in moduleIds`; orden:
 * module_id, position. Con `moduleIds` vacío devuelve [] sin consultar.
 */
export async function listBibliography(
  db: NodePgDatabase | Tx,
  hospitalId: string,
  moduleIds: readonly string[],
): Promise<BibliographyRow[]> {
  if (moduleIds.length === 0) return [];
  return db
    .select({
      moduleId: moduleLink.moduleId,
      title: moduleLink.title,
      source: moduleLink.source,
      url: moduleLink.url,
    })
    .from(moduleLink)
    .where(
      and(
        eq(moduleLink.hospitalId, hospitalId),
        eq(moduleLink.kind, "bibliography"),
        inArray(moduleLink.moduleId, [...moduleIds]),
      ),
    )
    .orderBy(asc(moduleLink.moduleId), asc(moduleLink.position));
}

// Biblioteca: la bibliografía de los módulos que quien llama puede ver. No lee
// datos privados, nombres ni correos.
import { type BibliographyRow, listBibliography, startedModules } from "@aeris/db";
import { type Actor, DomainError, type LibraryQuery, type LibraryResponse } from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { readerOf } from "../courses/courses.service.js";
import { listAccessibleModules } from "../modules/modules.service.js";

export async function listLibrary(
  deps: Pick<AppDeps, "db">,
  actor: Actor,
  query: LibraryQuery,
): Promise<LibraryResponse> {
  const { hospitalId, membershipId } = readerOf(actor);
  const started = membershipId
    ? await startedModules(deps.db, hospitalId, membershipId)
    : new Map<string, number>();
  let entries = await listAccessibleModules(deps.db, actor, started);

  // No existe, es de otro hospital, está retirado o no es visible: lo mismo.
  if (query.moduleId !== undefined) {
    entries = entries.filter(({ record }) => record.id === query.moduleId);
    if (entries.length === 0) throw new DomainError("NotFound");
  }

  const rows = await listBibliography(
    deps.db,
    hospitalId,
    entries.map(({ record }) => record.id),
  );
  const byModule = new Map<string, BibliographyRow[]>();
  for (const row of rows) {
    const found = byModule.get(row.moduleId);
    if (found) found.push(row);
    else byModule.set(row.moduleId, [row]);
  }

  return {
    modules: entries.flatMap(({ record, access }) => {
      const resources = (byModule.get(record.id) ?? []).map(({ title, source, url }) => ({
        title,
        source: source ?? "",
        url,
      }));
      if (resources.length === 0 && !access.canEdit) return [];
      const { id, name, published } = record;
      return [{ id, name, published, canEdit: access.canEdit, resources }];
    }),
  };
}

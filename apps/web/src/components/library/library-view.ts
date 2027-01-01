// Filtros de la Biblioteca (RF-BIB-01), resueltos en el navegador.
import type { LibraryModule } from "@aeris/shared";
import { fold } from "../modules/catalog";

export function filterLibrary(
  modules: readonly LibraryModule[],
  { moduleId, query }: { moduleId: string; query: string },
): LibraryModule[] {
  const wanted = fold(query.trim());
  return modules
    .filter((module) => moduleId === "" || module.id === moduleId)
    .flatMap((module) => {
      const resources = module.resources.filter(
        ({ title, source }) => fold(title).includes(wanted) || fold(source).includes(wanted),
      );
      // Un módulo sin recursos solo sale al elegirlo y sin buscar (RF-BIB-06).
      const chosenEmpty = moduleId !== "" && wanted === "" && module.resources.length === 0;
      return resources.length > 0 || chosenEmpty ? [{ ...module, resources }] : [];
    });
}

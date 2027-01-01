// Filtros del catálogo (RF-MOD-01), resueltos en el navegador.
import type { ModuleCard } from "@aeris/shared";

export type CatalogTab = "all" | "published" | "draft";

type Listed = Pick<ModuleCard, "name" | "published">;

const inTab = (module: Listed, tab: CatalogTab) =>
  tab === "all" || module.published === (tab === "published");

/** Sin mayúsculas ni acentos. */
export const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function filterModules<T extends Listed>(
  modules: readonly T[],
  { tab, query }: { tab: CatalogTab; query: string },
): T[] {
  const wanted = fold(query.trim());
  return modules.filter((m) => inTab(m, tab) && fold(m.name).includes(wanted));
}

/** La búsqueda no afecta a los contadores. */
export function tabCounts(modules: readonly Listed[]): Record<CatalogTab, number> {
  const count = (tab: CatalogTab) => modules.filter((m) => inTab(m, tab)).length;
  return { all: count("all"), published: count("published"), draft: count("draft") };
}

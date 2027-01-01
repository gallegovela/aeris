// Catálogo «Módulos formativos» (RF-MOD-01).
import { createRoute } from "@tanstack/react-router";
import { LayoutGrid, List } from "lucide-react";
import { useState } from "react";
import { type CatalogTab, filterModules, tabCounts } from "../../components/modules/catalog";
import { ConfigureModuleDialog } from "../../components/modules/ConfigureModuleDialog";
import { ModuleCardView } from "../../components/modules/ModuleCardView";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { useModules } from "../../hooks/use-modules";
import { campusRoute } from "../campus";

const TABS: { id: CatalogTab; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "published", label: "Publicados" },
  { id: "draft", label: "Borradores" },
];

const VIEWS = [
  { id: "cards", label: "Vista de tarjetas", Icon: LayoutGrid },
  { id: "list", label: "Vista de lista", Icon: List },
] as const;

const pressed = "aria-pressed:border-primary aria-pressed:bg-success-soft aria-pressed:text-primary";

function CatalogPage() {
  const modules = useModules();
  const [tab, setTab] = useState<CatalogTab>("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"cards" | "list">("cards");
  /** `null`: módulo nuevo; sin definir: diálogo cerrado. */
  const [editing, setEditing] = useState<string | null>();

  const { data } = modules;
  const counts = tabCounts(data?.modules ?? []);
  const shown = filterModules(data?.modules ?? [], { tab, query });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-serif text-3xl text-ink">Módulos formativos</h1>
        {data?.canCreate && <Button onClick={() => setEditing(null)}>Crear módulo</Button>}
      </div>

      {modules.error ? (
        <p role="alert" className="text-danger">
          {modules.error.message}
        </p>
      ) : !data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <>
          {data.staff && (
            <div className="flex flex-wrap gap-2">
              {TABS.map(({ id, label }) => (
                <Button
                  key={id}
                  variant="outline"
                  size="sm"
                  className={pressed}
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                >
                  {label} {counts[id]}
                </Button>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <Input
              type="search"
              aria-label="Buscar módulo"
              placeholder="Buscar módulo"
              className="min-w-0 flex-1"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {VIEWS.map(({ id, label, Icon }) => (
              <Button
                key={id}
                variant="outline"
                className={pressed}
                aria-label={label}
                aria-pressed={view === id}
                onClick={() => setView(id)}
              >
                <Icon aria-hidden="true" className="size-4" />
              </Button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p>No hay módulos</p>
          ) : (
            <ul
              className={
                view === "cards"
                  ? "grid grid-cols-1 gap-4 sm:grid-cols-2 desk:grid-cols-3"
                  : "flex flex-col gap-2"
              }
            >
              {shown.map((module) => (
                <ModuleCardView
                  key={module.id}
                  module={module}
                  view={view}
                  staff={data.staff}
                  onConfigure={setEditing}
                />
              ))}
            </ul>
          )}
        </>
      )}

      {editing !== undefined && (
        <ConfigureModuleDialog moduleId={editing} onClose={() => setEditing(undefined)} />
      )}
    </div>
  );
}

export const modulesRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/modulos",
  component: CatalogPage,
});

// «Biblioteca» (RF-BIB-01 a 06): lecturas de los módulos que se pueden ver.
import { createRoute } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { filterLibrary } from "../components/library/library-view";
import { ConfigureModuleDialog } from "../components/modules/ConfigureModuleDialog";
import { Button } from "../components/ui/button";
import { fieldClass, Input } from "../components/ui/input";
import { useLibrary } from "../hooks/use-modules";
import { campusRoute } from "./campus";

function LibraryPage() {
  const library = useLibrary();
  const [moduleId, setModuleId] = useState("");
  const [query, setQuery] = useState("");
  /** Sin definir: diálogo cerrado. */
  const [editing, setEditing] = useState<string>();

  const { data } = library;
  const shown = filterLibrary(data?.modules ?? [], { moduleId, query });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
      <div>
        <h1 className="font-serif text-3xl text-ink">Biblioteca</h1>
        <p className="text-muted">Guías y lecturas de cada módulo.</p>
      </div>

      {library.error ? (
        <p role="alert" className="text-danger">
          {library.error.message}
        </p>
      ) : !data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Módulo"
              className={`${fieldClass} min-w-0 sm:w-64`}
              value={moduleId}
              onChange={(event) => setModuleId(event.target.value)}
            >
              <option value="">Todos los módulos</option>
              {data.modules.map((module) => (
                <option key={module.id} value={module.id}>
                  {module.name}
                </option>
              ))}
            </select>
            <Input
              type="search"
              aria-label="Buscar recurso"
              placeholder="Buscar recurso"
              className="min-w-0 flex-1"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          {shown.length === 0 ? (
            <p>No hay recursos</p>
          ) : (
            shown.map((module) => (
              <section
                key={module.id}
                aria-label={module.name}
                className="flex min-w-0 flex-col gap-2 rounded-md border border-line bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h2 className="min-w-0 font-serif text-xl break-words text-ink">
                      {module.name}
                    </h2>
                    {!module.published && <span className="text-sm text-muted">Borrador</span>}
                  </div>
                  {module.canEdit && (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Editar recursos de ${module.name}`}
                      onClick={() => setEditing(module.id)}
                    >
                      Editar recursos
                    </Button>
                  )}
                </div>
                {module.resources.length === 0 ? (
                  <p className="text-muted">Sin recursos todavía.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-line">
                    {module.resources.map((resource, index) => (
                      <li key={index}>
                        <a
                          href={resource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-3 py-2 hover:text-primary"
                        >
                          <span className="min-w-0 break-words">
                            <span className="block">{resource.title}</span>
                            {resource.source !== "" && (
                              <span className="block text-sm text-muted">{resource.source}</span>
                            )}
                          </span>
                          <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))
          )}
        </>
      )}

      {editing !== undefined && (
        <ConfigureModuleDialog
          moduleId={editing}
          section="bibliography"
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}

export const libraryRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/biblioteca",
  component: LibraryPage,
});

// Casos publicados de un módulo, para el residente (RF-CAS-10).
import { createRoute, Link } from "@tanstack/react-router";
import { useCases } from "../../hooks/use-cases";
import { campusRoute } from "../campus";

function CaseListPage() {
  const { moduleId } = caseListRoute.useParams();
  const list = useCases(moduleId);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Casos clínicos</h1>
      {list.error ? (
        <p role="alert" className="text-danger">
          {list.error.message}
        </p>
      ) : !list.data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <>
          <p className="font-medium break-words text-ink">{list.data.module.name}</p>
          <Link
            to="/modulos/$moduleId"
            params={{ moduleId }}
            className="self-start text-primary underline"
          >
            Volver al módulo
          </Link>
          {list.data.cases.length === 0 ? (
            <p>No hay casos disponibles</p>
          ) : (
            <ul aria-label="Casos" className="flex flex-col gap-2">
              {list.data.cases.map((item) => (
                <li
                  key={item.id}
                  className="flex min-w-0 flex-col gap-1 rounded-md border border-line bg-white p-4 break-words"
                >
                  <Link
                    to="/casos/$caseId"
                    params={{ caseId: item.id }}
                    className="text-primary underline"
                  >
                    {item.title}
                  </Link>
                  <span className="text-sm text-muted">
                    {item.decided ? "Resuelto" : "Pendiente"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export const caseListRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/modulos/$moduleId/casos",
  component: CaseListPage,
});

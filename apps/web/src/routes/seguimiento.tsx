// «Seguimiento» (RF-SEG-02 a 06): cumplimiento por residente y módulo.
import { createRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Pending } from "../components/dashboard/Stat";
import { TrackingCard } from "../components/tracking/TrackingCard";
import { fieldClass } from "../components/ui/input";
import { useMe } from "../hooks/use-me";
import { type TrackingFilters, useTracking } from "../hooks/use-tracking";
import { cacheScope } from "../lib/cache-scope";
import { campusRoute } from "./campus";

const NO_FILTERS: TrackingFilters = { moduleId: "", membershipId: "", onlyBehind: false };

function Tracking({ scope }: { scope: string }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const tracking = useTracking(scope, filters);
  const { data } = tracking;
  const change = (part: Partial<TrackingFilters>) => setFilters((now) => ({ ...now, ...part }));

  if (!data) return <Pending error={tracking.error} />;
  if (data.residents.length === 0) {
    return (
      <div className="flex flex-col gap-1">
        <h2 className="font-serif text-2xl text-ink">Sin residentes activos</h2>
        <p className="text-muted">
          El seguimiento aparece cuando un residente aprobado tiene un módulo asignado.
        </p>
      </div>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Módulo"
          className={`${fieldClass} min-w-0 sm:w-64`}
          value={filters.moduleId}
          onChange={(event) => change({ moduleId: event.target.value })}
        >
          <option value="">Todos los módulos</option>
          {data.modules.map((module) => (
            <option key={module.moduleId} value={module.moduleId}>
              {module.moduleName}
            </option>
          ))}
        </select>
        <select
          aria-label="Residente"
          className={`${fieldClass} min-w-0 sm:w-64`}
          value={filters.membershipId}
          onChange={(event) => change({ membershipId: event.target.value })}
        >
          <option value="">Todos los residentes</option>
          {data.residents.map((resident) => (
            <option key={resident.membershipId} value={resident.membershipId}>
              {resident.alias}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={filters.onlyBehind}
            onChange={(event) => change({ onlyBehind: event.target.checked })}
          />
          Solo retrasos
        </label>
      </div>
      {tracking.error && (
        <p role="alert" className="text-danger">
          {tracking.error.message}
        </p>
      )}
      {data.rows.length === 0 ? (
        <p>Ninguna fila con estos filtros</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.rows.map((row) => (
            <TrackingCard key={`${row.membershipId} ${row.moduleId}`} row={row} />
          ))}
        </ul>
      )}
    </>
  );
}

function TrackingPage() {
  const { data: me } = useMe();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
      <div>
        <h1 className="font-serif text-3xl text-ink">Seguimiento</h1>
        <p className="text-muted">
          El cumplimiento se mide por preguntas realizadas, independientemente de los aciertos.
        </p>
      </div>
      {me ? <Tracking scope={cacheScope(me)} /> : <p className="text-muted">Cargando…</p>}
      <p className="text-sm text-muted">
        Con ambas fechas configuradas, se compara el número de preguntas hechas con el ritmo
        previsto para el trimestre. Los resultados de los simulacros son privados.
      </p>
    </div>
  );
}

export const trackingRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/seguimiento",
  component: TrackingPage,
});

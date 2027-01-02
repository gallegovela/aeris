// «Mi progreso» (RF-SEG-01): el avance propio en cada módulo asignado.
import { createRoute } from "@tanstack/react-router";
import { Pending } from "../components/dashboard/Stat";
import { ProgressCard } from "../components/tracking/ProgressCard";
import { useMe } from "../hooks/use-me";
import { useProgress } from "../hooks/use-tracking";
import { cacheScope } from "../lib/cache-scope";
import { campusRoute } from "./campus";

function Progress({ scope }: { scope: string }) {
  const progress = useProgress(scope);

  if (!progress.data) return <Pending error={progress.error} />;
  if (progress.data.rows.length === 0) return <p>No tienes módulos asignados</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {progress.data.rows.map((row) => (
        <ProgressCard key={row.moduleId} row={row} />
      ))}
    </ul>
  );
}

function ProgressPage() {
  const { data: me } = useMe();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Mi progreso</h1>
      {me ? <Progress scope={cacheScope(me)} /> : <p className="text-muted">Cargando…</p>}
    </div>
  );
}

export const progressRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/mi-progreso",
  component: ProgressPage,
});

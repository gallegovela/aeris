// «Validación de logros» del equipo docente (RF-LOG-03 y 14). Ocultar los
// botones no es seguridad.
import type { AchievementReviewList, AchievementStaffRow, ReviewInput } from "@aeris/shared";
import { useQueryClient } from "@tanstack/react-query";
import { createRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AchievementCard } from "../../components/achievements/AchievementCard";
import { ReturnDialog } from "../../components/achievements/ReturnDialog";
import { filterReview, type StatusTab } from "../../components/achievements/view";
import { Button } from "../../components/ui/button";
import { fieldClass, Input } from "../../components/ui/input";
import { invalidateAchievements, useReviewList } from "../../hooks/use-achievements";
import { postJson } from "../../lib/api";
import { campusRoute } from "../campus";

const TABS: { tab: StatusTab; label: string }[] = [
  { tab: "all", label: "Todos" },
  { tab: "pending", label: "Pendientes" },
  { tab: "validated", label: "Validados" },
  { tab: "returned", label: "Devueltos" },
];

function Review({
  list,
  tab,
  onTab,
  onYear,
}: {
  list: AchievementReviewList;
  tab: StatusTab;
  onTab: (tab: StatusTab) => void;
  onYear: (year: number) => void;
}) {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  // La fila tal como se vio: su `revision` es la que se envía.
  const [returning, setReturning] = useState<AchievementStaffRow | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rows = filterReview(list.rows, tab, q);

  async function send(id: string, input: ReviewInput) {
    setBusy(true);
    setFailure(null);
    try {
      await postJson(`/api/achievements/${id}/review`, input);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "No se ha podido guardar.");
    }
    // También tras un error: la lista puede estar anticuada.
    await invalidateAchievements(queryClient);
    setReturning(null);
    setBusy(false);
  }

  return (
    <>
      <label className="flex max-w-40 flex-col gap-1 text-sm">
        Año
        <select
          className={fieldClass}
          value={list.year}
          onChange={(event) => onYear(Number(event.target.value))}
        >
          {list.years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </label>
      {list.pendingOtherYears.map(({ year, count }) => (
        <div
          key={year}
          className="flex flex-wrap items-center gap-3 rounded-md border border-accent p-3"
        >
          <p className="text-ink">
            Hay {count} logros pendientes en {year}.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onYear(year);
              onTab("pending");
            }}
          >
            Ver {year}
          </Button>
        </div>
      ))}
      <div role="group" aria-label="Estado" className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <Button
            key={item.tab}
            size="sm"
            variant={tab === item.tab ? "default" : "outline"}
            aria-pressed={tab === item.tab}
            onClick={() => onTab(item.tab)}
          >
            {item.label} ({list.counts[item.tab]})
          </Button>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Buscar
        <Input type="search" value={q} onChange={(event) => setQ(event.target.value)} />
      </label>
      {failure && (
        <p role="alert" className="text-sm text-danger">
          {failure}
        </p>
      )}
      {list.rows.length === 0 ? (
        <p>Todavía no hay logros en {list.year}</p>
      ) : rows.length === 0 ? (
        <p>No hay logros con ese filtro</p>
      ) : (
        <ul aria-label="Logros" className="flex flex-col gap-2">
          {rows.map((item) => (
            <AchievementCard
              key={item.id}
              item={item}
              owner={
                <p className="text-ink">
                  <span className="font-medium">{item.alias}</span>
                  {item.courseNames.length > 0 && (
                    <span className="text-muted"> · {item.courseNames.join(", ")}</span>
                  )}
                </p>
              }
            >
              {item.canReview && item.status !== "validated" && (
                <>
                  <Button
                    size="sm"
                    disabled={busy}
                    aria-label={`Validar ${item.title}`}
                    onClick={() =>
                      void send(item.id, { decision: "validate", revision: item.revision })
                    }
                  >
                    Validar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    aria-label={`Devolver ${item.title}`}
                    onClick={() => setReturning(item)}
                  >
                    Devolver
                  </Button>
                </>
              )}
            </AchievementCard>
          ))}
        </ul>
      )}

      {returning && (
        <ReturnDialog
          title={returning.title}
          busy={busy}
          onClose={() => setReturning(null)}
          onConfirm={(comment) =>
            void send(returning.id, {
              decision: "return",
              revision: returning.revision,
              comment,
            })
          }
        />
      )}
    </>
  );
}

function AchievementReviewPage() {
  const [year, setYear] = useState<number | undefined>(undefined);
  // Fuera de la lista: sobreviven al cambio de año.
  const [tab, setTab] = useState<StatusTab>("all");
  const list = useReviewList(year);

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl break-words text-ink">Validación de logros</h1>
      {list.error ? (
        <p role="alert" className="text-danger">
          {list.error.message}
        </p>
      ) : !list.data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <Review list={list.data} tab={tab} onTab={setTab} onYear={setYear} />
      )}
    </div>
  );
}

export const achievementReviewRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/logros/validacion",
  component: AchievementReviewPage,
});

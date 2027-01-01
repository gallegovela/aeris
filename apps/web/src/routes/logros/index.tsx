// «Logros» del residente (RF-LOG-01, 02, 05 y 06).
import type { AchievementRow, MyAchievements } from "@aeris/shared";
import { useQueryClient } from "@tanstack/react-query";
import { createRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AchievementCard } from "../../components/achievements/AchievementCard";
import { AchievementDialog } from "../../components/achievements/AchievementDialog";
import { Button } from "../../components/ui/button";
import { fieldClass } from "../../components/ui/input";
import { invalidateAchievements, useMyAchievements } from "../../hooks/use-achievements";
import { deleteJson } from "../../lib/api";
import { campusRoute } from "../campus";

function DeleteDialog({ item, onClose }: { item: AchievementRow; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  async function remove() {
    setBusy(true);
    setFailure(null);
    try {
      await deleteJson(`/api/achievements/${item.id}`);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "No se ha podido borrar.");
      setBusy(false);
      await invalidateAchievements(queryClient);
      return;
    }
    await invalidateAchievements(queryClient);
    onClose();
  }

  return (
    <dialog
      ref={ref}
      aria-label="Borrar logro"
      onClose={onClose}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-md border border-line bg-white p-4 text-text backdrop:bg-ink/50"
    >
      <p className="text-ink">¿Borrar este logro y su justificante?</p>
      <p className="break-words text-muted">{item.title}</p>
      {failure && (
        <p role="alert" className="text-sm text-danger">
          {failure}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => void remove()}>
          Borrar
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </dialog>
  );
}

function Achievements({
  list,
  onYear,
}: {
  list: MyAchievements;
  onYear: (year: number) => void;
}) {
  // `item` nulo: nuevo.
  const [editing, setEditing] = useState<{ item: AchievementRow | null } | null>(null);
  const [removing, setRemoving] = useState<AchievementRow | null>(null);

  return (
    <>
      <Button className="self-start" onClick={() => setEditing({ item: null })}>
        Registrar logro
      </Button>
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
      {list.returnedOtherYears.map(({ year, count }) => (
        <div
          key={year}
          className="flex flex-wrap items-center gap-3 rounded-md border border-accent p-3"
        >
          <p className="text-ink">
            Tienes {count} logros devueltos en {year}.
          </p>
          <Button variant="outline" size="sm" onClick={() => onYear(year)}>
            Ver {year}
          </Button>
        </div>
      ))}
      {list.rows.length === 0 ? (
        <p>Todavía no hay logros en {list.year}</p>
      ) : (
        <ul aria-label="Logros" className="flex flex-col gap-2">
          {list.rows.map((item) => (
            <AchievementCard key={item.id} item={item}>
              {item.status !== "validated" && (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Editar ${item.title}`}
                  onClick={() => setEditing({ item })}
                >
                  Editar
                </Button>
              )}
              {item.status === "pending" && (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Borrar ${item.title}`}
                  onClick={() => setRemoving(item)}
                >
                  Borrar
                </Button>
              )}
            </AchievementCard>
          ))}
        </ul>
      )}

      {editing && <AchievementDialog item={editing.item} onClose={() => setEditing(null)} />}
      {removing && <DeleteDialog item={removing} onClose={() => setRemoving(null)} />}
    </>
  );
}

function AchievementsPage() {
  const [year, setYear] = useState<number | undefined>(undefined);
  const list = useMyAchievements(year);

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Logros</h1>
      {list.error ? (
        <p role="alert" className="text-danger">
          {list.error.message}
        </p>
      ) : !list.data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <Achievements list={list.data} onYear={setYear} />
      )}
    </div>
  );
}

export const achievementsRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/logros",
  component: AchievementsPage,
});

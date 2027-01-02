// Un módulo en «Mi progreso» (RF-SEG-01 y 10).
import type { ProgressRow } from "@aeris/shared";
import { Link } from "@tanstack/react-router";
import { card } from "../dashboard/Stat";
import { dayLabel, StateLabel } from "./StateLabel";

export function ResumeLink({ moduleId }: { moduleId: string }) {
  return (
    <Link
      to="/modulos/$moduleId/estudio"
      params={{ moduleId }}
      search={{ desde: "pendiente" }}
      className="self-start text-primary underline"
    >
      Retomar
    </Link>
  );
}

export function ProgressCard({ row }: { row: ProgressRow }) {
  return (
    <li className={`${card} flex flex-col gap-1`}>
      <h2 className="font-serif text-xl text-ink">{row.moduleName}</h2>
      <p className="text-sm text-muted">
        {row.courseName === "" ? row.itineraryName : `${row.itineraryName} · ${row.courseName}`}
      </p>
      <p className="font-serif text-2xl text-ink">{row.percent} %</p>
      <p>
        {row.done} hechas · {row.missingToComplete} pendientes
      </p>
      <p>
        <StateLabel state={row.state} />
      </p>
      {row.state === "behind" && <p>Faltan {row.missingForPace} para el ritmo</p>}
      <p className="text-sm text-muted">Inicio: {dayLabel(row.startDate)}</p>
      <p className="text-sm text-muted">Fecha límite: {dayLabel(row.dueDate)}</p>
      {row.total > 0 && <ResumeLink moduleId={row.moduleId} />}
    </li>
  );
}

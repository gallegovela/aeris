// Una fila de «Seguimiento»: solo alias y agregados (RF-SEG-02 y 05).
import type { TrackingRow } from "@aeris/shared";
import { card } from "../dashboard/Stat";
import { dayLabel, StateLabel } from "./StateLabel";

export function TrackingCard({ row }: { row: TrackingRow }) {
  return (
    <li className={`${card} flex flex-col gap-1`}>
      <h2 className="font-serif text-xl text-ink">{row.alias}</h2>
      <p className="text-sm text-muted">
        {row.courseName} · {row.moduleName}
      </p>
      <p className="text-sm text-muted">Fecha límite: {dayLabel(row.dueDate)}</p>
      <p>
        {row.done} hechas · {row.missingToComplete} pendientes
      </p>
      <p className="font-serif text-2xl text-ink">{row.percent} %</p>
      <p>
        <StateLabel state={row.state} />
      </p>
      {row.state === "behind" && <p>Faltan {row.missingForPace} para el ritmo</p>}
    </li>
  );
}

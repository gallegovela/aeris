// Del residente solo hay lo que sale de su avance (RF-DSH-07 y 14).
import { nextDue, nextToStudy, type ProgressRow } from "@aeris/shared";
import { Link } from "@tanstack/react-router";
import { useProgress } from "../../hooks/use-tracking";
import { ResumeLink } from "../tracking/ProgressCard";
import { dayLabel, StateLabel } from "../tracking/StateLabel";
import { ComingSoon } from "./ComingSoon";
import { Block, card, Pending } from "./Stat";

const BLOCKS = ["Mi actividad", "Puntos", "Ranking", "Logros"];

function NextModule({ rows }: { rows: ProgressRow[] }) {
  const next = nextToStudy(rows);
  if (!next) return <p>No tienes módulos pendientes</p>;
  return (
    <div className={`${card} flex flex-col gap-1`}>
      <p className="font-medium text-ink">{next.moduleName}</p>
      <ResumeLink moduleId={next.moduleId} />
    </div>
  );
}

function MyModules({ rows }: { rows: ProgressRow[] }) {
  if (rows.length === 0) return <p>No tienes módulos asignados</p>;
  return (
    <>
      <ul className="grid gap-2 sm:grid-cols-2">
        {rows.map((row) => (
          <li key={row.moduleId} className={`${card} flex flex-col gap-1`}>
            <p className="font-medium text-ink">{row.moduleName}</p>
            <p>{row.percent} %</p>
            <p>
              <StateLabel state={row.state} />
            </p>
          </li>
        ))}
      </ul>
      <Link to="/mi-progreso" className="self-start text-primary underline">
        Ver mi progreso
      </Link>
    </>
  );
}

function NextDue({ rows }: { rows: ProgressRow[] }) {
  const next = nextDue(rows);
  if (!next) return <p>Sin fechas límite próximas</p>;
  return (
    <p className={card}>
      {next.moduleName} · {dayLabel(next.dueDate)}
    </p>
  );
}

export function ResidentPanel({ scope }: { scope: string }) {
  const progress = useProgress(scope);
  const rows = progress.data?.rows;
  // Sin respuesta no se afirma que no haya nada.
  const pending = <Pending error={progress.error} />;

  return (
    <>
      <Block title="Continuar estudiando">{rows ? <NextModule rows={rows} /> : pending}</Block>
      <Block title="Mis módulos">{rows ? <MyModules rows={rows} /> : pending}</Block>
      <Block title="Fecha límite">{rows ? <NextDue rows={rows} /> : pending}</Block>
      <ComingSoon blocks={BLOCKS} />
    </>
  );
}

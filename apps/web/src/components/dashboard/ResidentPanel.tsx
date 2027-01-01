// Del residente solo hay cifras de logros; lo demás, «Próximamente» (RF-DSH-07).
import { Link } from "@tanstack/react-router";
import { useAchievementSummary } from "../../hooks/use-achievements";
import { ComingSoon } from "./ComingSoon";
import { Block, card, Pending, Stat, Stats } from "./Stat";

const BLOCKS = [
  "Continuar estudiando",
  "Mis módulos",
  "Mi actividad",
  "Fecha límite",
  "Puntos",
  "Ranking",
];

export function ResidentPanel() {
  const summary = useAchievementSummary();

  return (
    <>
      <Block title="Logros">
        {summary.data ? (
          <div className={`${card} flex flex-col gap-2`}>
            <Stats>
              <Stat label="Pendientes de validar" value={summary.data.pending} />
              <Stat label="Devueltos" value={summary.data.returned} />
              <Stat label={`Validados en ${summary.data.year}`} value={summary.data.validated} />
            </Stats>
            <Link to="/logros" className="self-start text-sm font-medium text-primary underline">
              Ver mis logros
            </Link>
          </div>
        ) : (
          <Pending error={summary.error} />
        )}
      </Block>
      <ComingSoon blocks={BLOCKS} />
    </>
  );
}

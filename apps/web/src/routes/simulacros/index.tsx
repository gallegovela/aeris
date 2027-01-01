// Historial de simulacros (RF-PRA-13 y 21).
import type { AttemptSummary } from "@aeris/shared";
import { createRoute, Link } from "@tanstack/react-router";
import { scoreLabel } from "../../components/simulations/AttemptReview";
import { Button } from "../../components/ui/button";
import { useAttempts } from "../../hooks/use-attempts";
import { campusRoute } from "../campus";

const STATUS = { open: "Abierto", submitted: "Entregado", expired: "Vencido" } as const;

const dateTime = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  dateStyle: "short",
  timeStyle: "short",
});

function Entry({ attempt }: { attempt: AttemptSummary }) {
  const open = attempt.status === "open";
  const action = open ? "Continuar" : "Revisar";
  return (
    <li className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-white p-3">
      <div className="flex min-w-0 flex-col break-words">
        <span className="font-medium text-ink">{attempt.module.name}</span>
        <span className="text-sm text-muted">
          {dateTime.format(new Date(attempt.createdAt))} · {STATUS[attempt.status]}
        </span>
        <span className="text-sm text-muted">
          {attempt.answered} de {attempt.total} contestadas
        </span>
        {attempt.result && (
          <span className="text-ink">Nota: {scoreLabel(attempt.result.score)}</span>
        )}
      </div>
      <Button asChild variant={open ? "default" : "outline"}>
        <Link
          to="/simulacros/$attemptId"
          params={{ attemptId: attempt.id }}
          aria-label={`${action} simulacro de ${attempt.module.name}`}
        >
          {action}
        </Link>
      </Button>
    </li>
  );
}

function HistoryPage() {
  const history = useAttempts();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Simulacros</h1>
      {history.error ? (
        <p role="alert" className="text-danger">
          {history.error.message}
        </p>
      ) : !history.data ? (
        <p className="text-muted">Cargando…</p>
      ) : history.data.attempts.length === 0 ? (
        <>
          <p className="text-muted">
            Todavía no has hecho ningún simulacro. Genera uno desde la ficha de un módulo.
          </p>
          <Link to="/modulos" className="self-start text-primary underline">
            Ir a Módulos
          </Link>
        </>
      ) : (
        <ul aria-label="Historial de simulacros" className="flex flex-col gap-3">
          {history.data.attempts.map((attempt) => (
            <Entry key={attempt.id} attempt={attempt} />
          ))}
        </ul>
      )}
    </div>
  );
}

export const simulationsRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/simulacros",
  component: HistoryPage,
});

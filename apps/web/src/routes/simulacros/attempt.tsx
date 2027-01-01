// Un intento: abierto se responde; cerrado se revisa.
import { createRoute, Link } from "@tanstack/react-router";
import { AttemptReview } from "../../components/simulations/AttemptReview";
import { AttemptRunner } from "../../components/simulations/AttemptRunner";
import { useAttempt, useSaveSelection, useSubmitAttempt } from "../../hooks/use-attempts";
import { ApiError } from "../../lib/api";
import { campusRoute } from "../campus";

function AttemptView({ attemptId }: { attemptId: string }) {
  const attempt = useAttempt(attemptId);
  // Aquí y no en el intento abierto: los avisos siguen al pasar a la revisión.
  const selection = useSaveSelection(attemptId);
  const submit = useSubmitAttempt(attemptId);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      <Link to="/simulacros" className="self-start text-primary underline">
        Volver a Simulacros
      </Link>
      <h1 className="font-serif text-3xl text-ink">Simulacro</h1>
      {selection.errors.map((error) => (
        <p key={error.itemId} role="alert" className="text-danger">
          {error.message}
        </p>
      ))}
      {submit.error && (
        <p role="alert" className="text-danger">
          {submit.error instanceof ApiError
            ? submit.error.message
            : "No se ha podido completar la operación. Inténtalo de nuevo."}
        </p>
      )}
      {!attempt.data ? (
        attempt.error ? (
          <p role="alert" className="text-danger">
            {attempt.error.message}
          </p>
        ) : (
          <p className="text-muted">Cargando…</p>
        )
      ) : (
        <>
          <p className="break-words text-muted">{attempt.data.module.name}</p>
          {attempt.data.status === "open" ? (
            <AttemptRunner
              attempt={attempt.data}
              pending={selection.pending}
              submitting={submit.isPending}
              onSelect={selection.save}
              onSubmit={() => submit.mutate()}
            />
          ) : (
            <AttemptReview attempt={attempt.data} />
          )}
        </>
      )}
    </div>
  );
}

function AttemptPage() {
  const { attemptId } = attemptRoute.useParams();
  return <AttemptView key={attemptId} attemptId={attemptId} />;
}

export const attemptRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/simulacros/$attemptId",
  component: AttemptPage,
});

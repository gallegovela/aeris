// Configuración de un simulacro (RF-PRA-09 y 20).
import { zodResolver } from "@hookform/resolvers/zod";
import {
  type AttemptConfig,
  attemptConfigSchema,
  type AttemptSetup,
  type SimulationStatus,
} from "@aeris/shared";
import { createRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm, useWatch } from "react-hook-form";
import { Field } from "../../components/field";
import { Button } from "../../components/ui/button";
import { fieldClass } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { useAttemptSetup, useCreateAttempt } from "../../hooks/use-attempts";
import { ApiError } from "../../lib/api";
import { campusRoute } from "../campus";

const STATUS: Record<SimulationStatus, string> = {
  all: "Todas",
  answered: "Contestadas",
  failed: "Falladas",
  favorite: "Favoritas",
  doubtful: "Dudosas",
};

function SetupForm({ setup }: { setup: AttemptSetup }) {
  const moduleId = setup.module.id;
  const navigate = useNavigate();
  const create = useCreateAttempt(moduleId);
  const form = useForm<AttemptConfig>({
    resolver: zodResolver(attemptConfigSchema),
    defaultValues: {
      count: setup.total,
      topics: [],
      status: "all",
      shuffleOptions: false,
      minutes: 0,
    },
  });
  const chosen = useWatch({ control: form.control, name: "topics" });
  const { errors } = form.formState;

  const toggle = (topic: string, checked: boolean) =>
    form.setValue(
      "topics",
      checked ? [...chosen, topic] : chosen.filter((other) => other !== topic),
    );

  async function start(config: AttemptConfig) {
    try {
      const { id } = await create.mutateAsync(config);
      await navigate({ to: "/simulacros/$attemptId", params: { attemptId: id } });
    } catch {
      // El aviso sale de `create.error`; el formulario se conserva.
    }
  }

  return (
    <form noValidate className="flex min-w-0 flex-col gap-3" onSubmit={form.handleSubmit(start)}>
      <Field
        id="count"
        label="Número de preguntas"
        type="number"
        min={1}
        error={errors.count && "Escribe un número entero de preguntas, al menos 1."}
        {...form.register("count", { valueAsNumber: true })}
      />
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="font-medium text-ink">Temas</legend>
        <p className="text-sm text-muted">Sin marcar ninguno entran todos</p>
        {setup.topics.map((topic) => (
          <label key={topic} className="flex min-w-0 items-start gap-2">
            <input
              type="checkbox"
              className="mt-1 size-4 shrink-0 accent-primary"
              checked={chosen.includes(topic)}
              onChange={(event) => toggle(topic, event.target.checked)}
            />
            <span className="min-w-0 break-words">{topic}</span>
          </label>
        ))}
      </fieldset>
      <Label htmlFor="status">Preguntas</Label>
      <select id="status" className={fieldClass} {...form.register("status")}>
        {Object.entries(STATUS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          {...form.register("shuffleOptions")}
        />
        Mezclar opciones
      </label>
      <Field
        id="minutes"
        label="Tiempo en minutos (0 = sin límite)"
        type="number"
        min={0}
        error={errors.minutes && "Escribe los minutos con un número entero (0 = sin límite)."}
        {...form.register("minutes", { valueAsNumber: true })}
      />
      {create.error && (
        <p role="alert" className="text-danger">
          {create.error instanceof ApiError
            ? create.error.message
            : "No se ha podido completar la operación. Inténtalo de nuevo."}
        </p>
      )}
      <Button type="submit" className="self-start" disabled={create.isPending}>
        Empezar simulacro
      </Button>
    </form>
  );
}

function NewSimulationPage() {
  const { moduleId } = newSimulationRoute.useParams();
  const setup = useAttemptSetup(moduleId);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      <Link
        to="/modulos/$moduleId"
        params={{ moduleId }}
        className="self-start text-primary underline"
      >
        Volver a la ficha
      </Link>
      <h1 className="font-serif text-3xl text-ink">Generar simulacro</h1>
      {setup.error ? (
        <p role="alert" className="text-danger">
          {setup.error.message}
        </p>
      ) : !setup.data || !setup.isFetchedAfterMount ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <p className="break-words text-muted">{setup.data.module.name}</p>
            <p className="font-medium text-ink">{setup.data.total} preguntas en el banco</p>
          </div>
          <SetupForm key={moduleId} setup={setup.data} />
        </>
      )}
    </div>
  );
}

export const newSimulationRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/modulos/$moduleId/simulacro",
  component: NewSimulationPage,
});

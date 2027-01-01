// Entrada general «Banco de preguntas», con selector de módulo (RF-BNK-01).
import { createRoute, useNavigate } from "@tanstack/react-router";
import { fieldClass } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { useModules } from "../../hooks/use-modules";
import { campusRoute } from "../campus";

export function ModuleSelector({
  moduleId,
  tab = "questions",
}: {
  moduleId: string;
  tab?: "questions" | "cases";
}) {
  const modules = useModules();
  const navigate = useNavigate();

  if (modules.error) {
    return (
      <p role="alert" className="text-danger">
        {modules.error.message}
      </p>
    );
  }
  if (!modules.data) return <p className="text-muted">Cargando…</p>;
  const readable = modules.data.modules.filter((module) => module.canReadBank);
  if (readable.length === 0) return <p>No hay módulos</p>;

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor="bank-module">Módulo</Label>
      <select
        id="bank-module"
        className={fieldClass}
        value={moduleId}
        onChange={(event) => {
          if (event.target.value === "") return;
          void navigate({
            to: tab === "cases" ? "/banco/$moduleId/casos" : "/banco/$moduleId",
            params: { moduleId: event.target.value },
          });
        }}
      >
        <option value="">Elige un módulo</option>
        {readable.map((module) => (
          <option key={module.id} value={module.id}>
            {module.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function BankEntryPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Banco de preguntas</h1>
      <ModuleSelector moduleId="" />
    </div>
  );
}

export const bankRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/banco",
  component: BankEntryPage,
});

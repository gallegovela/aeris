// Pestaña «Casos» del banco de un módulo (RF-CAS-10). Ocultar los botones no es
// seguridad.
import type { CaseStaffList } from "@aeris/shared";
import { createRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CaseDialog } from "../../components/clinical-cases/CaseDialog";
import { CasePreview } from "../../components/clinical-cases/CasePreview";
import { BankTabs } from "../../components/question-bank/BankTabs";
import { Button } from "../../components/ui/button";
import { useStaffCases } from "../../hooks/use-cases";
import { campusRoute } from "../campus";
import { ModuleSelector } from "./index";

type Open = { kind: "preview"; id: string } | { kind: "edit"; id: string | null };

function Cases({ list }: { list: CaseStaffList }) {
  const { module, canEdit, cases } = list;
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);

  return (
    <>
      <h2 className="font-serif text-2xl break-words text-ink">{module.name}</h2>
      <p className="text-xs font-semibold tracking-widest text-muted uppercase">
        {module.published ? "Publicado" : "Borrador"}
      </p>
      {canEdit && (
        <Button className="self-start" onClick={() => setOpen({ kind: "edit", id: null })}>
          Nuevo caso
        </Button>
      )}
      {cases.length === 0 ? (
        <p>Todavía no hay casos</p>
      ) : (
        <ul aria-label="Casos" className="flex flex-col gap-2">
          {cases.map((item) => (
            <li
              key={item.id}
              className="flex min-w-0 flex-col gap-2 rounded-md border border-line bg-white p-4 break-words"
            >
              <p className="text-ink">{item.title}</p>
              <p className="flex flex-wrap gap-2 text-sm text-muted">
                <span>{item.published ? "Publicado" : "Borrador"}</span>
                <span>Versión {item.version}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Vista previa de ${item.title}`}
                  onClick={() => setOpen({ kind: "preview", id: item.id })}
                >
                  Vista previa
                </Button>
                {canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Editar caso ${item.title}`}
                    onClick={() => setOpen({ kind: "edit", id: item.id })}
                  >
                    Editar
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {open?.kind === "preview" && <CasePreview id={open.id} onClose={close} />}
      {open?.kind === "edit" && (
        <CaseDialog moduleId={module.id} caseId={open.id} onClose={close} />
      )}
    </>
  );
}

function ModuleCasesBankPage() {
  const { moduleId } = casesBankRoute.useParams();
  const list = useStaffCases(moduleId);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Banco de preguntas</h1>
      <ModuleSelector moduleId={moduleId} tab="cases" />
      <BankTabs moduleId={moduleId} current="cases" />
      {list.error ? (
        <p role="alert" className="text-danger">
          {list.error.message}
        </p>
      ) : !list.data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        // Los diálogos no pasan de un módulo a otro.
        <Cases key={moduleId} list={list.data} />
      )}
    </div>
  );
}

export const casesBankRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/banco/$moduleId/casos",
  component: ModuleCasesBankPage,
});

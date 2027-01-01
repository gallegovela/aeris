// Banco de un módulo (RF-BNK-01). Ocultar los botones no es seguridad.
import { outsideSyllabus, type QuestionList, type QuestionRow, TOPIC_WARNING } from "@aeris/shared";
import { useQueryClient } from "@tanstack/react-query";
import { createRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ConfigureModuleDialog } from "../../components/modules/ConfigureModuleDialog";
import { BankTabs } from "../../components/question-bank/BankTabs";
import { bankSummary, filterQuestions } from "../../components/question-bank/filter";
import { ImportDialog } from "../../components/question-bank/ImportDialog";
import { QuestionDialog } from "../../components/question-bank/QuestionDialog";
import { QuestionPreview } from "../../components/question-bank/QuestionPreview";
import { Button } from "../../components/ui/button";
import { fieldClass, Input } from "../../components/ui/input";
import { invalidateQuestions, useBank } from "../../hooks/use-questions";
import { useModule } from "../../hooks/use-modules";
import { deleteJson } from "../../lib/api";
import { campusRoute } from "../campus";
import { ModuleSelector } from "./index";

function DeleteDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  const remove = async () => {
    setSending(true);
    setFailure(null);
    try {
      await deleteJson(`/api/questions/${id}`);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "No se ha podido eliminar.");
      setSending(false);
      return;
    }
    await invalidateQuestions(queryClient);
    onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-label="Eliminar pregunta"
      onClose={onClose}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-md border border-line bg-white p-4 text-text backdrop:bg-ink/50"
    >
      <h2 className="mb-2 font-serif text-2xl text-ink">Eliminar pregunta</h2>
      <p>Dejará de contar para el avance. No se puede deshacer.</p>
      {failure && (
        <p role="alert" className="mt-2 text-danger">
          {failure}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={sending} onClick={() => void remove()}>
          Eliminar
        </Button>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </dialog>
  );
}

type Open =
  | { kind: "preview" | "delete"; id: string }
  | { kind: "edit"; id: string | null }
  | { kind: "import" | "configure" };

function Row({
  row,
  topics,
  canEdit,
  onOpen,
}: {
  row: QuestionRow;
  topics: string[];
  canEdit: boolean;
  onOpen: (open: Open) => void;
}) {
  const { id, position } = row;
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-md border border-line bg-white p-4 break-words">
      <p className="text-xs font-semibold tracking-widest text-muted uppercase">
        {position} · {row.topic}
      </p>
      <p className="whitespace-pre-line text-ink">{row.stem}</p>
      {outsideSyllabus(row.topic, topics) && (
        <p className="text-sm text-muted">{TOPIC_WARNING}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          aria-label={`Vista previa ${position}`}
          onClick={() => onOpen({ kind: "preview", id })}
        >
          Vista previa
        </Button>
        {canEdit && (
          <>
            <Button
              variant="outline"
              size="sm"
              aria-label={`Editar pregunta ${position}`}
              onClick={() => onOpen({ kind: "edit", id })}
            >
              Editar
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label={`Eliminar pregunta ${position}`}
              onClick={() => onOpen({ kind: "delete", id })}
            >
              Eliminar
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

function Bank({ bank }: { bank: QuestionList }) {
  const { module, canEdit, questions } = bank;
  const card = useModule(module.id);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("");
  const [open, setOpen] = useState<Open | null>(null);

  const topics = [...new Set(questions.map((row) => row.topic))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
  // El tema elegido puede desaparecer al editar o eliminar.
  const chosen = topics.includes(topic) ? topic : "";
  const shown = filterQuestions(questions, { query, topic: chosen });
  const close = () => setOpen(null);

  return (
    <>
      <h2 className="font-serif text-2xl break-words text-ink">{module.name}</h2>
      <p className="text-xs font-semibold tracking-widest text-muted uppercase">
        {module.published ? "Publicado" : "Borrador"}
      </p>
      {module.pilotNotice && (
        <p className="rounded-md border border-accent bg-white p-3 text-ink">
          Banco piloto pendiente de revisión docente
        </p>
      )}
      <p className="text-muted">{bankSummary(questions)}</p>
      <div className="flex flex-wrap gap-2">
        {canEdit && (
          <>
            <Button onClick={() => setOpen({ kind: "edit", id: null })}>Nueva pregunta</Button>
            <Button variant="outline" onClick={() => setOpen({ kind: "import" })}>
              Importar CSV
            </Button>
          </>
        )}
        <Button asChild variant="outline">
          <a href={`/api/modules/${module.id}/questions/export`} download>
            Exportar CSV
          </a>
        </Button>
        {card.data?.canEdit && (
          <Button variant="outline" onClick={() => setOpen({ kind: "configure" })}>
            Configurar módulo
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          type="search"
          aria-label="Buscar pregunta"
          placeholder="Buscar pregunta"
          className="min-w-0 flex-1"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          aria-label="Tema"
          className={`${fieldClass} w-auto max-w-full`}
          value={chosen}
          onChange={(event) => setTopic(event.target.value)}
        >
          <option value="">Todos los temas</option>
          {topics.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>
      {questions.length === 0 ? (
        <p>Todavía no hay preguntas</p>
      ) : shown.length === 0 ? (
        <p>Ninguna pregunta coincide</p>
      ) : (
        <ol aria-label="Preguntas" className="flex flex-col gap-2">
          {shown.map((row) => (
            <Row
              key={row.id}
              row={row}
              topics={module.topics}
              canEdit={canEdit}
              onOpen={setOpen}
            />
          ))}
        </ol>
      )}

      {open?.kind === "preview" && <QuestionPreview id={open.id} onClose={close} />}
      {open?.kind === "edit" && (
        <QuestionDialog
          moduleId={module.id}
          questionId={open.id}
          topics={module.topics}
          onClose={close}
        />
      )}
      {open?.kind === "delete" && <DeleteDialog id={open.id} onClose={close} />}
      {open?.kind === "import" && <ImportDialog moduleId={module.id} onClose={close} />}
      {open?.kind === "configure" && (
        <ConfigureModuleDialog moduleId={module.id} onClose={close} />
      )}
    </>
  );
}

function ModuleBankPage() {
  const { moduleId } = moduleBankRoute.useParams();
  const bank = useBank(moduleId);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Banco de preguntas</h1>
      <ModuleSelector moduleId={moduleId} />
      <BankTabs moduleId={moduleId} current="questions" />
      {bank.error ? (
        <p role="alert" className="text-danger">
          {bank.error.message}
        </p>
      ) : !bank.data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        // Los filtros y diálogos no pasan de un módulo a otro.
        <Bank key={moduleId} bank={bank.data} />
      )}
    </div>
  );
}

export const moduleBankRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/banco/$moduleId",
  component: ModuleBankPage,
});

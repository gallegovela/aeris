// Estudio guiado (RF-PRA-01 a 08).
import {
  firstPending,
  type Letter,
  type MarksInput,
  progressPercent,
  type StudyQuestion,
} from "@aeris/shared";
import { createRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { StudyMap } from "../../components/study/StudyMap";
import { StudyPanel } from "../../components/study/StudyPanel";
import {
  useConfirm,
  useSaveCursor,
  useSaveMarks,
  useStudy,
  useStudyQuestion,
} from "../../hooks/use-study";
import { ApiError } from "../../lib/api";
import { campusRoute } from "../campus";

type Notice = { questionId: string | null; message: string };

function Study({ moduleId, fromPending }: { moduleId: string; fromPending: boolean }) {
  const state = useStudy(moduleId);
  // `undefined`: todavía sin posición.
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const [notice, setNotice] = useState<Notice | null>(null);
  const question = useStudyQuestion(moduleId, current ?? null);
  const confirm = useConfirm(moduleId);
  const saveCursor = useSaveCursor(moduleId);
  const saveMarks = useSaveMarks(moduleId);

  // Una sola vez y con el estado recién pedido, nunca con uno antiguo de la caché.
  if (current === undefined && state.data && state.isFetchedAfterMount && !state.error) {
    // «Retomar» abre la primera pendiente, sin guardar el cursor (RF-SEG-10).
    const pending = fromPending ? firstPending(state.data.items) : null;
    setCurrent(pending ?? state.data.resumeQuestionId);
  }

  function goTo(questionId: string) {
    setCurrent(questionId);
    setNotice(null);
    saveCursor.mutate(questionId);
  }

  async function confirmAnswer({ questionId, versionId }: StudyQuestion, selected: Letter) {
    setNotice(null);
    try {
      await confirm.mutateAsync({ questionId, versionId, selected });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setNotice({ questionId, message });
      if (!(error instanceof ApiError) || error.status !== 404) return;
      const { data } = await state.refetch();
      if (!data || data.items.some((item) => item.questionId === questionId)) return;
      // Ya no se ofrece: a la posición que toque, con el aviso.
      setCurrent((now) => (now === questionId ? data.resumeQuestionId : now));
      setNotice({ questionId: data.resumeQuestionId, message });
    }
  }

  function mark(questionId: string, marks: MarksInput) {
    setNotice(null);
    saveMarks.mutate(
      { questionId, ...marks },
      { onError: (error) => setNotice({ questionId, message: error.message }) },
    );
  }

  const items = state.data?.items ?? [];
  const index = items.findIndex((item) => item.questionId === current);
  const item = items[index];
  const previous = items[index - 1];
  const next = index < 0 ? undefined : items[index + 1];
  const message = notice && notice.questionId === current ? notice.message : null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      <Link
        to="/modulos/$moduleId"
        params={{ moduleId }}
        className="self-start text-primary underline"
      >
        Volver a la ficha
      </Link>
      <h1 className="font-serif text-3xl text-ink">Estudio guiado</h1>
      {current === undefined || !state.data ? (
        state.error ? (
          <p role="alert" className="text-danger">
            {state.error.message}
          </p>
        ) : (
          <p className="text-muted">Cargando…</p>
        )
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <p className="break-words text-muted">{state.data.module.name}</p>
            <p className="font-medium text-ink">
              Tu avance: {state.data.progress.done} de {state.data.progress.total} preguntas (
              {progressPercent(state.data.progress.done, state.data.progress.total)} %)
            </p>
          </div>
          {question.data ? (
            <StudyPanel
              question={question.data}
              marks={{ favorite: item?.favorite ?? false, doubtful: item?.doubtful ?? false }}
              savingMarks={saveMarks.isPending}
              notice={message}
              onMarks={(marks) => mark(question.data.questionId, marks)}
              onConfirm={(selected) => void confirmAnswer(question.data, selected)}
              onPrevious={previous ? () => goTo(previous.questionId) : null}
              onNext={next ? () => goTo(next.questionId) : null}
            />
          ) : question.error ? (
            <p role="alert" className="text-danger">
              {question.error.message}
            </p>
          ) : current === null ? (
            <p className="text-muted">Este módulo no tiene preguntas.</p>
          ) : (
            <p className="text-muted">Cargando…</p>
          )}
          <StudyMap items={items} currentId={current} onSelect={goTo} />
        </>
      )}
    </div>
  );
}

function StudyPage() {
  const { moduleId } = studyRoute.useParams();
  const { desde } = studyRoute.useSearch();
  return <Study key={moduleId} moduleId={moduleId} fromPending={desde === "pendiente"} />;
}

export const studyRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/modulos/$moduleId/estudio",
  validateSearch: (search: Record<string, unknown>): { desde?: "pendiente" } =>
    search.desde === "pendiente" ? { desde: "pendiente" } : {},
  component: StudyPage,
});

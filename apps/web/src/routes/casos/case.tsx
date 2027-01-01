// Un caso para el residente: una decisión y su explicación (RF-CAS-02).
import { type CaseView as CaseData, ERRORS, type Letter } from "@aeris/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { CaseView } from "../../components/clinical-cases/CaseView";
import { invalidateCases, useCase } from "../../hooks/use-cases";
import { ApiError, postJson } from "../../lib/api";
import { fileUrl } from "../../lib/files";
import { campusRoute } from "../campus";

function ResidentCase({ caseId }: { caseId: string }) {
  const item = useCase(caseId);
  const queryClient = useQueryClient();
  // La elección va con su versión: el caso puede cambiar mientras se lee.
  const [choice, setChoice] = useState<{ version: number; letter: Letter } | null>(null);
  const decide = useMutation({
    mutationFn: (body: { version: number; selected: Letter }) =>
      postJson<CaseData>(`/api/cases/${encodeURIComponent(caseId)}/decision`, body),
    onSuccess: () => invalidateCases(queryClient),
    onError: async (error) => {
      if (
        error instanceof ApiError &&
        (error.code === "CaseChanged" || error.code === "AlreadyDecided")
      ) {
        await invalidateCases(queryClient);
      }
    },
  });

  if (item.error) {
    return (
      <p role="alert" className="text-danger">
        {item.error.message}
      </p>
    );
  }
  const { data } = item;
  if (!data) return <p className="text-muted">Cargando…</p>;

  const selected =
    data.decision?.selected ?? (choice?.version === data.version ? choice.letter : null);
  const stale = data.decision === null && choice !== null && choice.version !== data.version;
  const alert = stale ? ERRORS.CaseChanged.message : decide.error?.message;

  return (
    <>
      <h1 className="font-serif text-3xl break-words text-ink">{data.title}</h1>
      <CaseView
        body={data.body}
        options={data.options}
        imageSrc={data.imageFileId ? fileUrl(data.imageFileId) : null}
        selected={selected}
        onSelect={(letter) => {
          setChoice({ version: data.version, letter });
          decide.reset();
        }}
        onConfirm={() => {
          if (choice && selected !== null) {
            decide.mutate({ version: choice.version, selected: choice.letter });
          }
        }}
        busy={decide.isPending}
        solution={data.decision}
      />
      {alert && (
        <p role="alert" className="text-danger">
          {alert}
        </p>
      )}
      <Link
        to="/modulos/$moduleId/casos"
        params={{ moduleId: data.moduleId }}
        className="self-start text-primary underline"
      >
        Volver a los casos
      </Link>
    </>
  );
}

function CasePage() {
  const { caseId } = caseRoute.useParams();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      {/* Ni la elección ni el error pasan de un caso a otro. */}
      <ResidentCase key={caseId} caseId={caseId} />
    </div>
  );
}

export const caseRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/casos/$caseId",
  component: CasePage,
});

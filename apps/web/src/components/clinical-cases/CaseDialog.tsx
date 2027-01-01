// Diálogo «Nuevo caso» / «Editar caso» (`caseId` nulo: nuevo).
import { zodResolver } from "@hookform/resolvers/zod";
import { type CaseDetail, type CaseInput, caseInputSchema, LETTERS } from "@aeris/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { type FieldErrors, useForm, useWatch } from "react-hook-form";
import { invalidateCases, useStaffCase } from "../../hooks/use-cases";
import { postJson, putJson } from "../../lib/api";
import { Field } from "../field";
import { ImageUpload } from "../files/ImageUpload";
import { Button } from "../ui/button";
import { fieldClass } from "../ui/input";
import { Label } from "../ui/label";

const areaClass = `${fieldClass} h-28 py-2`;

function FieldError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {message}
    </p>
  );
}

/** El de la lista entera o el de la primera opción que falla. */
function optionsError(errors: FieldErrors<CaseInput>): string | undefined {
  const { options } = errors;
  if (!options) return undefined;
  if (options.message ?? options.root?.message) return options.message ?? options.root?.message;
  return LETTERS.map((_, index) => options[index]?.message).find(Boolean);
}

function defaultsOf(item: CaseDetail | undefined): CaseInput {
  return {
    title: item?.title ?? "",
    body: item?.body ?? "",
    options: item?.options ?? ["", "", "", ""],
    // Sin ninguna marcada: lo rechaza la validación.
    referenceOption: item?.referenceOption ?? ("" as CaseInput["referenceOption"]),
    explanation: item?.explanation ?? "",
    imageFileId: item?.imageFileId ?? null,
    published: item?.published ?? false,
  };
}

function CaseForm({
  moduleId,
  item,
  onClose,
}: {
  moduleId: string;
  item: CaseDetail | undefined;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [defaults] = useState(() => defaultsOf(item));
  const form = useForm<CaseInput>({
    resolver: zodResolver(caseInputSchema),
    defaultValues: defaults,
  });
  const [options, referenceOption, imageFileId] = useWatch({
    control: form.control,
    name: ["options", "referenceOption", "imageFileId"],
  });
  const [failure, setFailure] = useState<string | null>(null);
  const { errors, isSubmitting } = form.formState;

  const setCount = (count: number) => {
    form.setValue(
      "options",
      Array.from({ length: count }, (_, index) => options[index] ?? ""),
    );
    // Si la de referencia desaparece, no queda ninguna marcada.
    if (LETTERS.indexOf(referenceOption) >= count) {
      form.setValue("referenceOption", "" as CaseInput["referenceOption"]);
    }
  };

  const submit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      if (item) await putJson(`/api/cases/${item.id}`, values);
      else await postJson(`/api/modules/${moduleId}/cases`, values);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "No se ha podido guardar.");
      return;
    }
    await invalidateCases(queryClient);
    onClose();
  });

  return (
    <form noValidate className="flex min-w-0 flex-col gap-3" onSubmit={submit}>
      <p className="rounded-md border border-accent p-3 text-ink">
        No uses datos de pacientes reales: el caso debe ser inventado.
      </p>
      {item && (
        <p className="text-sm text-muted">
          Si cambias el contenido, los residentes podrán decidir de nuevo.
        </p>
      )}
      <Field
        id="case-title"
        label="Título"
        autoComplete="off"
        error={errors.title?.message}
        {...form.register("title")}
      />
      <Label htmlFor="case-body">Historia clínica</Label>
      <textarea id="case-body" className={areaClass} {...form.register("body")} />
      <FieldError message={errors.body?.message} />

      <ImageUpload
        purpose="case_image"
        value={imageFileId}
        onChange={(ref) => form.setValue("imageFileId", ref?.id ?? null)}
      />

      <Label htmlFor="case-option-count">Número de opciones</Label>
      <select
        id="case-option-count"
        className={fieldClass}
        value={options.length}
        onChange={(event) => setCount(Number(event.target.value))}
      >
        {[2, 3, 4, 5, 6].map((count) => (
          <option key={count} value={count}>
            {count}
          </option>
        ))}
      </select>
      {options.map((_, index) => {
        const letter = LETTERS[index] ?? "A";
        return (
          <div key={letter} className="flex min-w-0 flex-col gap-1">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="referenceOption"
                className="size-4 accent-primary"
                checked={referenceOption === letter}
                onChange={() => form.setValue("referenceOption", letter)}
              />
              Referencia {letter}
            </label>
            <Field
              id={`case-option-${letter}`}
              label={`Opción ${letter}`}
              autoComplete="off"
              {...form.register(`options.${index}`)}
            />
          </div>
        );
      })}
      <FieldError message={optionsError(errors)} />
      <FieldError message={errors.referenceOption?.message} />

      <Label htmlFor="case-explanation">Explicación docente</Label>
      <textarea id="case-explanation" className={areaClass} {...form.register("explanation")} />
      <FieldError message={errors.explanation?.message} />

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-primary" {...form.register("published")} />
        Publicar para residentes
      </label>
      {failure && (
        <p role="alert" className="text-sm text-danger">
          {failure}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting}>
        Guardar
      </Button>
    </form>
  );
}

export function CaseDialog({
  moduleId,
  caseId,
  onClose,
}: {
  moduleId: string;
  caseId: string | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const item = useStaffCase(caseId);
  // El formulario toma sus valores una sola vez: que no sean los de la caché.
  const ready = caseId === null || (item.data && item.isFetchedAfterMount);

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Caso"
      // El visor de la imagen también es un `dialog`: su cierre no cierra este.
      onClose={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[90vh] w-[min(42rem,calc(100%-2rem))] overflow-x-hidden overflow-y-auto rounded-md border border-line bg-white p-4 text-text backdrop:bg-ink/50"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-serif text-2xl text-ink">
          {caseId === null ? "Nuevo caso" : "Editar caso"}
        </h2>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Cerrar
        </Button>
      </div>
      {item.error ? (
        <p role="alert" className="text-danger">
          {item.error.message}
        </p>
      ) : !ready ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <CaseForm moduleId={moduleId} item={item.data} onClose={onClose} />
      )}
    </dialog>
  );
}

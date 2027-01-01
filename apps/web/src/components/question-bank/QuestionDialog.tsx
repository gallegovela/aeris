// Diálogo «Nueva pregunta» / «Editar pregunta» (`questionId` nulo: nueva).
import { zodResolver } from "@hookform/resolvers/zod";
import {
  httpsUrlSchema,
  LETTERS,
  outsideSyllabus,
  type QuestionDetail,
  type QuestionInput,
  questionInputSchema,
  TOPIC_WARNING,
} from "@aeris/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { type FieldErrors, useForm, useWatch } from "react-hook-form";
import { invalidateQuestions, useQuestion } from "../../hooks/use-questions";
import { postJson, putJson } from "../../lib/api";
import { Field } from "../field";
import { ImageUpload } from "../files/ImageUpload";
import { ImageViewer } from "../files/ImageViewer";
import { Button } from "../ui/button";
import { fieldClass } from "../ui/input";
import { Label } from "../ui/label";

const areaClass = `${fieldClass} h-28 py-2`;
const emptyToNull = (value: unknown) =>
  typeof value === "string" && value.trim() !== "" ? value : null;

function FieldError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {message}
    </p>
  );
}

/** El de la lista entera o el de la primera opción que falla. */
function optionsError(errors: FieldErrors<QuestionInput>): string | undefined {
  const { options } = errors;
  if (!options) return undefined;
  if (options.message ?? options.root?.message) return options.message ?? options.root?.message;
  return LETTERS.map((_, index) => options[index]?.message).find(Boolean);
}

function defaultsOf(question: QuestionDetail | undefined): QuestionInput {
  return {
    topic: question?.topic ?? "",
    stem: question?.stem ?? "",
    options: question?.options ?? ["", "", "", ""],
    // Sin ninguna marcada: lo rechaza la validación.
    correct: question?.correct ?? ("" as QuestionInput["correct"]),
    explanation: question?.explanation ?? "",
    reference: question?.reference ?? "",
    sourceUrl: question?.sourceUrl ?? null,
    imageFileId: question?.imageFileId ?? null,
    imageUrl: question?.imageUrl ?? null,
  };
}

function QuestionForm({
  moduleId,
  question,
  topics,
  onClose,
}: {
  moduleId: string;
  question: QuestionDetail | undefined;
  topics: string[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [defaults] = useState(() => defaultsOf(question));
  const form = useForm<QuestionInput>({
    resolver: zodResolver(questionInputSchema),
    defaultValues: defaults,
  });
  const [topic, options, correct, imageFileId, imageUrl] = useWatch({
    control: form.control,
    name: ["topic", "options", "correct", "imageFileId", "imageUrl"],
  });
  const [failure, setFailure] = useState<string | null>(null);
  const { errors, isSubmitting } = form.formState;
  const link = httpsUrlSchema.safeParse(imageUrl ?? "");

  const setCount = (count: number) => {
    form.setValue(
      "options",
      Array.from({ length: count }, (_, index) => options[index] ?? ""),
    );
    // Si la correcta desaparece, no queda ninguna marcada.
    if (LETTERS.indexOf(correct) >= count) {
      form.setValue("correct", "" as QuestionInput["correct"]);
    }
  };

  const submit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      if (question) await putJson(`/api/questions/${question.id}`, values);
      else await postJson(`/api/modules/${moduleId}/questions`, values);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "No se ha podido guardar.");
      return;
    }
    await invalidateQuestions(queryClient);
    onClose();
  });

  return (
    <form noValidate className="flex min-w-0 flex-col gap-3" onSubmit={submit}>
      <Field
        id="topic"
        label="Tema"
        list="syllabus-topics"
        autoComplete="off"
        error={errors.topic?.message}
        {...form.register("topic")}
      />
      <datalist id="syllabus-topics">
        {topics.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
      {topic.trim() !== "" && outsideSyllabus(topic, topics) && (
        <p className="text-sm text-muted">{TOPIC_WARNING}</p>
      )}
      <Label htmlFor="stem">Enunciado</Label>
      <textarea id="stem" className={areaClass} {...form.register("stem")} />
      <FieldError message={errors.stem?.message} />

      <ImageUpload
        purpose="question_image"
        value={imageFileId}
        disabled={Boolean(imageUrl)}
        onChange={(ref) => form.setValue("imageFileId", ref?.id ?? null)}
      />
      <Field
        id="imageUrl"
        label="Enlace de la imagen (HTTPS)"
        type="url"
        disabled={imageFileId !== null}
        error={errors.imageUrl?.message}
        {...form.register("imageUrl", { setValueAs: emptyToNull })}
      />
      {link.success && (
        <div>
          <ImageViewer src={link.data} alt="Imagen del enlace" />
        </div>
      )}

      <Label htmlFor="option-count">Número de opciones</Label>
      <select
        id="option-count"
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
                name="correct"
                className="size-4 accent-primary"
                checked={correct === letter}
                onChange={() => form.setValue("correct", letter)}
              />
              Correcta {letter}
            </label>
            <Field
              id={`option-${letter}`}
              label={`Opción ${letter}`}
              autoComplete="off"
              {...form.register(`options.${index}`)}
            />
          </div>
        );
      })}
      <FieldError message={optionsError(errors)} />
      <FieldError message={errors.correct?.message} />

      <Label htmlFor="explanation">Comentario explicativo</Label>
      <textarea id="explanation" className={areaClass} {...form.register("explanation")} />
      <FieldError message={errors.explanation?.message} />
      <Field
        id="reference"
        label="Referencia bibliográfica"
        error={errors.reference?.message}
        {...form.register("reference")}
      />
      <Field
        id="sourceUrl"
        label="Enlace a la fuente (HTTPS)"
        type="url"
        error={errors.sourceUrl?.message}
        {...form.register("sourceUrl", { setValueAs: emptyToNull })}
      />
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

export function QuestionDialog({
  moduleId,
  questionId,
  topics,
  onClose,
}: {
  moduleId: string;
  questionId: string | null;
  topics: string[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const question = useQuestion(questionId);
  // El formulario toma sus valores una sola vez: que no sean los de la caché.
  const ready = questionId === null || (question.data && question.isFetchedAfterMount);

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Pregunta"
      // El visor de la imagen también es un `dialog`: su cierre no cierra este.
      onClose={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[90vh] w-[min(42rem,calc(100%-2rem))] overflow-x-hidden overflow-y-auto rounded-md border border-line bg-white p-4 text-text backdrop:bg-ink/50"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-serif text-2xl text-ink">
          {questionId === null ? "Nueva pregunta" : "Editar pregunta"}
        </h2>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Cerrar
        </Button>
      </div>
      {question.error ? (
        <p role="alert" className="text-danger">
          {question.error.message}
        </p>
      ) : !ready ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <QuestionForm
          moduleId={moduleId}
          question={question.data}
          topics={topics}
          onClose={onClose}
        />
      )}
    </dialog>
  );
}

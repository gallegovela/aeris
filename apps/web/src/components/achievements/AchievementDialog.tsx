// Diálogo «Registrar logro» / «Corregir logro» (`item` nulo: nuevo).
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ACHIEVEMENT_CATEGORIES,
  type AchievementInput,
  achievementInputSchema,
  type AchievementRow,
  CATEGORY_LABELS,
  madridToday,
  PROOF_VISIBILITY_NOTICE,
} from "@aeris/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { invalidateAchievements } from "../../hooks/use-achievements";
import { postJson, putJson } from "../../lib/api";
import { Field } from "../field";
import { ProofUpload } from "../files/ProofUpload";
import { Button } from "../ui/button";
import { fieldClass } from "../ui/input";
import { Label } from "../ui/label";

function FieldError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {message}
    </p>
  );
}

function defaultsOf(item: AchievementRow | null): AchievementInput {
  return {
    // Sin ninguna elegida: lo rechaza la validación.
    category: item?.category ?? ("" as AchievementInput["category"]),
    title: item?.title ?? "",
    doneOn: item?.doneOn ?? "",
    description: item?.description ?? "",
    proofFileId: item?.proofFileId ?? "",
  };
}

export function AchievementDialog({
  item,
  onClose,
}: {
  item: AchievementRow | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const [defaults] = useState(() => defaultsOf(item));
  const form = useForm<AchievementInput>({
    resolver: zodResolver(achievementInputSchema),
    defaultValues: defaults,
  });
  const proofFileId = useWatch({ control: form.control, name: "proofFileId" });
  const [uploading, setUploading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { errors, isSubmitting } = form.formState;
  const title = item ? "Corregir logro" : "Registrar logro";

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  const submit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      if (item) await putJson(`/api/achievements/${item.id}`, values);
      else await postJson("/api/achievements", values);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "No se ha podido guardar.");
      return;
    }
    await invalidateAchievements(queryClient);
    onClose();
  });

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      className="m-auto max-h-[90vh] w-[min(36rem,calc(100%-2rem))] overflow-x-hidden overflow-y-auto rounded-md border border-line bg-white p-4 text-text backdrop:bg-ink/50"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-serif text-2xl text-ink">{title}</h2>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Cerrar
        </Button>
      </div>
      <form noValidate className="flex min-w-0 flex-col gap-3" onSubmit={submit}>
        <Label htmlFor="achievement-category">Categoría</Label>
        <select id="achievement-category" className={fieldClass} {...form.register("category")}>
          <option value="">Elige una categoría</option>
          {ACHIEVEMENT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {CATEGORY_LABELS[category]}
            </option>
          ))}
        </select>
        <FieldError message={errors.category?.message} />
        <Field
          id="achievement-title"
          label="Título"
          autoComplete="off"
          error={errors.title?.message}
          {...form.register("title")}
        />
        <Field
          id="achievement-done-on"
          label="Fecha de realización"
          type="date"
          max={madridToday(new Date())}
          error={errors.doneOn?.message}
          {...form.register("doneOn")}
        />
        <Label htmlFor="achievement-description">Descripción o referencia (opcional)</Label>
        <textarea
          id="achievement-description"
          className={`${fieldClass} h-28 py-2`}
          {...form.register("description")}
        />
        <FieldError message={errors.description?.message} />

        <p className="rounded-md border border-accent p-3 text-sm text-ink">
          {PROOF_VISIBILITY_NOTICE}
        </p>
        <ProofUpload
          value={proofFileId || null}
          onBusyChange={setUploading}
          onChange={(file) =>
            form.setValue("proofFileId", file?.id ?? "", {
              shouldValidate: form.formState.isSubmitted,
            })
          }
        />
        <FieldError message={errors.proofFileId?.message} />

        {failure && (
          <p role="alert" className="text-sm text-danger">
            {failure}
          </p>
        )}
        {/* Hasta que la subida termina, el formulario conserva el justificante anterior. */}
        <Button type="submit" disabled={isSubmitting || uploading}>
          {item?.status === "returned" ? "Reenviar" : "Guardar"}
        </Button>
      </form>
    </dialog>
  );
}

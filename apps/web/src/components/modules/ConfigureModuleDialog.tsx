// Diálogo «Configurar módulo»: crear (`moduleId` nulo) o editar.
import { zodResolver } from "@hookform/resolvers/zod";
import {
  type ModuleDetail,
  type ModuleOptions,
  type UpdateModule,
  updateModuleSchema,
} from "@aeris/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { useModule, useModuleOptions } from "../../hooks/use-modules";
import { invalidateQuestions } from "../../hooks/use-questions";
import { Field } from "../field";
import { Button } from "../ui/button";
import { fieldClass } from "../ui/input";
import { Label } from "../ui/label";
import { coverSrc, COVERS } from "./covers";
import { saveModule } from "./save-module";

const areaClass = `${fieldClass} h-28 py-2`;
const groupClass = "flex min-w-0 flex-col gap-2 rounded-md border border-line p-3";
const legendClass = "px-1 font-serif text-lg text-ink";
const MAX_LINKS = 50;

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className={groupClass}>
      <legend className={legendClass}>{title}</legend>
      {children}
    </fieldset>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {message}
    </p>
  );
}

function Check({ label, ...props }: React.ComponentProps<"input"> & { label: string }) {
  return (
    <label className="flex min-w-0 items-start gap-2 text-sm break-words">
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" {...props} />
      <span className="min-w-0">{label}</span>
    </label>
  );
}

const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

const emptyToNull = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

function defaultsOf(module: ModuleDetail | undefined): UpdateModule {
  return {
    name: module?.name ?? "",
    cover: module?.cover ?? 1,
    description: module?.description ?? "",
    syllabus: module?.syllabus ?? "",
    courseIds: module?.courses.map((course) => course.id) ?? [],
    residentIds: module?.residents?.map((resident) => resident.membershipId) ?? [],
    startDate: module?.startDate ?? null,
    dueDate: module?.dueDate ?? null,
    mandatory: module?.mandatory ?? false,
    simulationsAllowed: module?.simulationsAllowed ?? false,
    pilotNotice: module?.pilotNotice ?? false,
    activities: module?.activities ?? [],
    bibliography: module?.bibliography ?? [],
  };
}

/** Apartado en el que se abre el diálogo. */
type Section = "bibliography";

function ModuleForm({
  module,
  options,
  section,
  onClose,
}: {
  module: ModuleDetail | undefined;
  options: ModuleOptions;
  section: Section | undefined;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const bibliographyRef = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (section !== "bibliography") return;
    bibliographyRef.current?.scrollIntoView({ block: "start" });
    bibliographyRef.current?.focus();
  }, [section]);
  const [defaults] = useState(() => defaultsOf(module));
  const form = useForm<UpdateModule>({
    resolver: zodResolver(updateModuleSchema),
    defaultValues: defaults,
  });
  const activities = useFieldArray({ control: form.control, name: "activities" });
  const bibliography = useFieldArray({ control: form.control, name: "bibliography" });
  const [cover, courseIds, residentIds] = useWatch({
    control: form.control,
    name: ["cover", "courseIds", "residentIds"],
  });
  /** Cambian si un guardado queda a medias: el reintento parte de ahí. */
  const [current, setCurrent] = useState({
    id: module?.id ?? null,
    wasPublished: module?.published ?? false,
  });
  const [publish, setPublish] = useState(module?.published ?? false);
  const [chosen, setChosen] = useState(module?.itineraryId ?? options.itineraries[0]?.id ?? "");
  const [failure, setFailure] = useState<{ notice: string | null; message: string } | null>(null);

  const itinerary = options.itineraries.find((item) => item.id === chosen);
  const residents =
    itinerary?.residents.filter(
      (r) => r.status === "active" || defaults.residentIds.includes(r.membershipId),
    ) ?? [];
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setFailure(null);
    const result = await saveModule({
      ...current,
      publish,
      input: current.id === null ? { ...values, itineraryId: chosen } : values,
    });
    // La cabecera del banco (nombre, estado, aviso y temario) sale de sus consultas.
    await invalidateQuestions(queryClient);
    if (result.ok) return onClose();
    setCurrent({ id: result.id, wasPublished: result.wasPublished });
    setFailure(result);
  });

  return (
    <form noValidate className="flex min-w-0 flex-col gap-3" onSubmit={submit}>
      {current.id === null && options.itineraries.length > 1 && (
        <>
          <Label htmlFor="itinerary">Itinerario</Label>
          <select
            id="itinerary"
            className={fieldClass}
            value={chosen}
            onChange={(event) => {
              setChosen(event.target.value);
              form.setValue("courseIds", []);
              form.setValue("residentIds", []);
            }}
          >
            {options.itineraries.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </>
      )}
      <Field
        id="name"
        label="Nombre del módulo"
        autoComplete="off"
        error={errors.name?.message}
        {...form.register("name")}
      />
      <Group title="Portada">
        <div className="grid grid-cols-2 gap-2 desk:grid-cols-3">
          {COVERS.map((item) => (
            <label key={item.id} className="flex min-w-0 flex-col gap-1 text-sm">
              <img src={coverSrc(item.id)} alt="" className="aspect-[2/1] w-full rounded-md" />
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name="cover"
                  className="accent-primary"
                  checked={cover === item.id}
                  onChange={() => form.setValue("cover", item.id)}
                />
                {item.label}
              </span>
            </label>
          ))}
        </div>
      </Group>
      <Label htmlFor="description">Descripción</Label>
      <textarea id="description" className={areaClass} {...form.register("description")} />
      <FieldError message={errors.description?.message} />
      <Label htmlFor="syllabus">Temario trimestral</Label>
      <textarea
        id="syllabus"
        className={areaClass}
        placeholder="Un tema por línea"
        {...form.register("syllabus")}
      />
      <FieldError message={errors.syllabus?.message} />

      <Group title="Asignación y calendario">
        {itinerary?.courses.map((course) => (
          <Check
            key={course.id}
            label={course.name}
            checked={courseIds.includes(course.id)}
            onChange={() => form.setValue("courseIds", toggle(courseIds, course.id))}
          />
        ))}
        {residents.map((r) => (
          <Check
            key={r.membershipId}
            label={`${r.alias} · ${r.courseName}${r.status === "suspended" ? " · Suspendido" : ""}`}
            checked={residentIds.includes(r.membershipId)}
            onChange={() => form.setValue("residentIds", toggle(residentIds, r.membershipId))}
          />
        ))}
        <Field
          id="startDate"
          label="Inicio"
          type="date"
          error={errors.startDate?.message}
          {...form.register("startDate", { setValueAs: emptyToNull })}
        />
        <Field
          id="dueDate"
          label="Fecha límite"
          type="date"
          error={errors.dueDate?.message}
          {...form.register("dueDate", { setValueAs: emptyToNull })}
        />
        <Check label="Estudio obligatorio" {...form.register("mandatory")} />
        <Check label="Permitir simulacros" {...form.register("simulationsAllowed")} />
      </Group>

      <Group title="Otras actividades">
        {activities.fields.map((field, index) => (
          <div key={field.id} className="flex min-w-0 flex-col gap-1">
            <Field
              id={`activity-title-${index}`}
              label="Título"
              error={errors.activities?.[index]?.title?.message}
              {...form.register(`activities.${index}.title`)}
            />
            <Field
              id={`activity-url-${index}`}
              label="Enlace HTTPS"
              type="url"
              error={errors.activities?.[index]?.url?.message}
              {...form.register(`activities.${index}.url`)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => activities.remove(index)}
            >
              Quitar actividad
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          disabled={activities.fields.length >= MAX_LINKS}
          onClick={() => activities.append({ title: "", url: "" })}
        >
          Añadir actividad
        </Button>
      </Group>

      <fieldset ref={bibliographyRef} tabIndex={-1} className={groupClass}>
        <legend className={legendClass}>Bibliografía</legend>
        {bibliography.fields.map((field, index) => (
          <div key={field.id} className="flex min-w-0 flex-col gap-1">
            <Field
              id={`bibliography-title-${index}`}
              label="Título"
              error={errors.bibliography?.[index]?.title?.message}
              {...form.register(`bibliography.${index}.title`)}
            />
            <Field
              id={`bibliography-source-${index}`}
              label="Fuente"
              error={errors.bibliography?.[index]?.source?.message}
              {...form.register(`bibliography.${index}.source`)}
            />
            <Field
              id={`bibliography-url-${index}`}
              label="Enlace HTTPS"
              type="url"
              error={errors.bibliography?.[index]?.url?.message}
              {...form.register(`bibliography.${index}.url`)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => bibliography.remove(index)}
            >
              Quitar recurso
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          disabled={bibliography.fields.length >= MAX_LINKS}
          onClick={() => bibliography.append({ title: "", source: "", url: "" })}
        >
          Añadir recurso
        </Button>
      </fieldset>

      <Check
        label="Publicar para residentes asignados"
        checked={publish}
        onChange={(event) => setPublish(event.target.checked)}
      />
      <Check label="Mostrar aviso de contenido piloto" {...form.register("pilotNotice")} />
      {failure && (
        <div role="alert" className="text-sm text-danger">
          {failure.notice && <p>{failure.notice}</p>}
          <p>{failure.message}</p>
        </div>
      )}
      <Button type="submit" disabled={isSubmitting}>
        Guardar
      </Button>
    </form>
  );
}

export function ConfigureModuleDialog({
  moduleId,
  section,
  onClose,
}: {
  moduleId: string | null;
  section?: Section;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const module = useModule(moduleId);
  const options = useModuleOptions(true);
  const error = options.error ?? module.error;
  // El formulario toma sus valores una sola vez: que no sean los de la caché.
  const ready =
    options.data &&
    options.isFetchedAfterMount &&
    (moduleId === null || (module.data && module.isFetchedAfterMount));

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Configurar módulo"
      onClose={onClose}
      className="m-auto max-h-[90vh] w-[min(42rem,calc(100%-2rem))] overflow-x-hidden overflow-y-auto rounded-md border border-line bg-white p-4 text-text backdrop:bg-ink/50"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-serif text-2xl text-ink">Configurar módulo</h2>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Cerrar
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-danger">
          {error.message}
        </p>
      ) : !ready ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <ModuleForm
          module={module.data}
          options={options.data}
          section={section}
          onClose={onClose}
        />
      )}
    </dialog>
  );
}

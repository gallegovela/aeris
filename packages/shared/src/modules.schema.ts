// Contratos de los módulos formativos (RF-MOD-01 a 10). Las longitudes se miden
// en puntos de código, como `char_length` en la base de datos.
import { z } from "zod";

const text = (min: number, max: number, message: string) =>
  z.string().refine((value) => {
    const { length } = [...value];
    return length >= min && length <= max;
  }, message);

const trimmed = (min: number, max: number, message: string) =>
  z.string().trim().pipe(text(min, max, message));

const URL_ERROR = "El enlace debe empezar por https://";

/** Con `https://` en minúsculas, como el CHECK de la base de datos. */
export const httpsUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) => [...value].length <= 2000 && value.startsWith("https://") && URL.canParse(value),
    URL_ERROR,
  );

const linkTitle = trimmed(1, 200, "Escribe un título de 200 caracteres como máximo.");

export const activityInputSchema = z.strictObject({ title: linkTitle, url: httpsUrlSchema });
export const bibliographyInputSchema = z.strictObject({
  title: linkTitle,
  source: trimmed(0, 200, "La fuente admite 200 caracteres como máximo."),
  url: httpsUrlSchema,
});

const day = z.iso.date("Fecha no válida.").nullable();

/** Todos obligatorios: el `PUT` sustituye el módulo entero. */
const fields = {
  name: trimmed(1, 90, "Escribe un nombre de 90 caracteres como máximo."),
  cover: z.number().int().min(1).max(6),
  description: text(0, 1500, "La descripción admite 1.500 caracteres como máximo."),
  syllabus: text(0, 15000, "El temario admite 15.000 caracteres como máximo."),
  courseIds: z.array(z.uuid()).max(100),
  residentIds: z.array(z.uuid()).max(500),
  startDate: day,
  dueDate: day,
  mandatory: z.boolean(),
  simulationsAllowed: z.boolean(),
  pilotNotice: z.boolean(),
  activities: z.array(activityInputSchema).max(50),
  bibliography: z.array(bibliographyInputSchema).max(50),
};

const datesInOrder = (body: { startDate: string | null; dueDate: string | null }) =>
  !body.startDate || !body.dueDate || body.dueDate >= body.startDate;
const datesError = {
  path: ["dueDate"],
  message: "La fecha límite no puede ser anterior al inicio.",
};

export const createModuleSchema = z
  .strictObject({ ...fields, itineraryId: z.uuid() })
  .refine(datesInOrder, datesError);
export type CreateModule = z.infer<typeof createModuleSchema>;

export const updateModuleSchema = z.strictObject(fields).refine(datesInOrder, datesError);
export type UpdateModule = z.infer<typeof updateModuleSchema>;

export const recipientResidentSchema = z.object({
  membershipId: z.uuid(),
  alias: z.string(),
  courseName: z.string(),
  status: z.enum(["active", "suspended"]),
});
export type RecipientResident = z.infer<typeof recipientResidentSchema>;

export const moduleCardSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  cover: z.number().int(),
  published: z.boolean(),
  itineraryId: z.uuid(),
  itineraryName: z.string(),
  /** Por `position`. */
  courses: z.array(z.object({ id: z.uuid(), name: z.string() })),
  /** Preguntas vigentes. */
  questionCount: z.number().int(),
  canEdit: z.boolean(),
  /** Docente del módulo o consulta de plataforma (`question.read`). */
  canReadBank: z.boolean(),
  /** El de quien llama, si accede como residente. */
  progress: z.object({ done: z.number().int(), total: z.number().int() }).nullable(),
  /** «Fuera de plazo» de quien llama; `false` sin `progress`. */
  overdue: z.boolean(),
});
export type ModuleCard = z.infer<typeof moduleCardSchema>;

export const modulesResponseSchema = z.object({
  modules: z.array(moduleCardSchema),
  /** Pinta las pestañas: administrador o tutor de algún itinerario. */
  staff: z.boolean(),
  /** Membresía activa y administrador o tutor. */
  canCreate: z.boolean(),
});
export type ModulesResponse = z.infer<typeof modulesResponseSchema>;

export const moduleDetailSchema = moduleCardSchema.extend({
  description: z.string(),
  syllabus: z.string(),
  startDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  mandatory: z.boolean(),
  simulationsAllowed: z.boolean(),
  pilotNotice: z.boolean(),
  activities: z.array(activityInputSchema),
  bibliography: z.array(bibliographyInputSchema),
  /** Residentes concretos; `null` si quien llama no es docente de este módulo. */
  residents: z.array(recipientResidentSchema).nullable(),
});
export type ModuleDetail = z.infer<typeof moduleDetailSchema>;

export const moduleOptionsSchema = z.object({
  itineraries: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      courses: z.array(z.object({ id: z.uuid(), name: z.string() })),
      residents: z.array(recipientResidentSchema),
    }),
  ),
});
export type ModuleOptions = z.infer<typeof moduleOptionsSchema>;

export const moduleIdSchema = z.object({ id: z.uuid() });

/** Temas del temario: líneas recortadas, no vacías y sin repetir, en orden. */
export function topicsOf(syllabus: string): string[] {
  const lines = syllabus.split("\n").map((line) => line.trim());
  return [...new Set(lines.filter((line) => line !== ""))];
}

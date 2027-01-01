// Contratos de la Biblioteca (RF-BIB-01 a 06): solo lectura de la bibliografía.
import { z } from "zod";
import { bibliographyInputSchema } from "./modules.schema.js";

export const libraryQuerySchema = z.object({ moduleId: z.uuid().optional() });
export const libraryModuleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** `false` → «Borrador». */
  published: z.boolean(),
  /** «Editar recursos». */
  canEdit: z.boolean(),
  /** `source` vacío es `""`. */
  resources: z.array(bibliographyInputSchema),
});
export const libraryResponseSchema = z.object({ modules: z.array(libraryModuleSchema) });
export type LibraryQuery = z.infer<typeof libraryQuerySchema>;
export type LibraryModule = z.infer<typeof libraryModuleSchema>;
export type LibraryResponse = z.infer<typeof libraryResponseSchema>;

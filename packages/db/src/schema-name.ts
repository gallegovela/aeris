export const DEFAULT_SCHEMA = "public";

/** Esquemas de una ejecución de pruebas: los únicos que se pueden borrar. */
export const TEST_SCHEMA = /^t_[0-9]{14}_[0-9a-f]{6}$/;

const SCHEMA_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

export function assertSchemaName(name: string): string {
  if (!SCHEMA_NAME.test(name)) throw new Error("Nombre de esquema no válido");
  return name;
}

// La aplicación y los CLI tal como van en la imagen `runtime` (design.md §Imagen de
// pruebas). Sin la variable, los tests fallan: no se omiten.
export function runtimePath(path: string): string {
  const dir = process.env.AERIS_RUNTIME_DIR;
  if (!dir) throw new Error("Falta AERIS_RUNTIME_DIR: ejecuta las pruebas con test:stack:run");
  return `${dir}/${path}`;
}

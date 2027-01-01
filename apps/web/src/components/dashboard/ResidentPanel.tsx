// El residente no tiene cifras todavía (RF-DSH-07).
import { ComingSoon } from "./ComingSoon";

const BLOCKS = [
  "Continuar estudiando",
  "Mis módulos",
  "Mi actividad",
  "Fecha límite",
  "Puntos",
  "Ranking",
  "Logros",
];

export function ResidentPanel() {
  return <ComingSoon blocks={BLOCKS} />;
}

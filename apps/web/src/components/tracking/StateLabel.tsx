import { isBehind, type PaceState, STATE_LABELS } from "@aeris/shared";

const tone = (state: PaceState) => {
  if (isBehind(state)) return "text-danger";
  return state === "no_pace" ? "text-muted" : "text-primary";
};

export function StateLabel({ state }: { state: PaceState }) {
  return <span className={`font-medium ${tone(state)}`}>{STATE_LABELS[state]}</span>;
}

/** `YYYY-MM-DD` como `dd/mm/aaaa`, sin zonas horarias. */
export const dayLabel = (day: string | null) =>
  day ? day.split("-").reverse().join("/") : "Sin fecha";

import type { MeResponse } from "@aeris/shared";
import { useSwitchHospital } from "../../hooks/use-switch-hospital";
import { hospitalChoices } from "./hospital-choices";

export function HospitalSwitcher({ me }: { me: MeResponse }) {
  const switchHospital = useSwitchHospital();
  const choices = hospitalChoices(me);

  if (choices.kind === "none") return null;
  if (choices.kind === "label") {
    return <span className="text-sm font-medium text-ink">{choices.name}</span>;
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <select
        aria-label="Hospital"
        className="h-10 w-full min-w-0 rounded-md border border-line bg-white px-2 text-sm text-ink"
        value={choices.value}
        disabled={switchHospital.isPending}
        onChange={(event) => switchHospital.mutate(event.target.value)}
      >
        {choices.value === "" && (
          <option value="" disabled>
            Elige un hospital
          </option>
        )}
        {choices.options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
      {switchHospital.error && (
        <p role="alert" className="text-xs text-danger">
          {switchHospital.error.message}
        </p>
      )}
    </div>
  );
}

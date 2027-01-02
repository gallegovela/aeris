// Panel de Inicio según el rol mayor (RF-DSH-01 y 10).
import type { MeResponse } from "@aeris/shared";
import { cacheScope } from "../../lib/cache-scope";
import { dashboardView } from "../../lib/dashboard-view";
import { AdminPanel } from "./AdminPanel";
import { PlatformPanel } from "./PlatformPanel";
import { ResidentPanel } from "./ResidentPanel";
import { TutorPanel } from "./TutorPanel";

const stack = "mt-3 flex min-w-0 flex-col gap-6";

export function Dashboard({ me }: { me: MeResponse }) {
  const { platform, panel } = dashboardView(me);
  const scope = cacheScope(me);

  if (platform) {
    return (
      <div className={stack}>
        <PlatformPanel scope={scope} chosen={panel !== null} />
        {panel === "admin" && me.hospital && (
          <section aria-label={me.hospital.name} className="flex min-w-0 flex-col gap-6">
            <h2 className="font-serif text-3xl text-ink">{me.hospital.name}</h2>
            <AdminPanel scope={scope} />
          </section>
        )}
      </div>
    );
  }
  if (panel === null) return null;
  return (
    <div className={stack}>
      {panel === "admin" && <AdminPanel scope={scope} />}
      {panel === "tutor" && <TutorPanel scope={scope} />}
      {panel === "resident" && <ResidentPanel scope={scope} />}
    </div>
  );
}

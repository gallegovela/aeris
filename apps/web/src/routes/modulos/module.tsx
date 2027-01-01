// Ficha del módulo (RF-MOD-05).
import { type ModuleDetail, progressPercent, topicsOf } from "@aeris/shared";
import { createRoute, Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { ConfigureModuleDialog } from "../../components/modules/ConfigureModuleDialog";
import { coverSrc } from "../../components/modules/covers";
import { Button } from "../../components/ui/button";
import { useModule } from "../../hooks/use-modules";
import { campusRoute } from "../campus";

/** `YYYY-MM-DD` como `dd/mm/aaaa`, sin zonas horarias. */
const dayLabel = (day: string | null) =>
  day ? day.split("-").reverse().join("/") : "Sin fecha";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="font-serif text-2xl text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Links({ items }: { items: { title: string; url: string; source?: string }[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item, index) => (
        <li key={index} className="min-w-0 break-words">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline"
          >
            {item.title}
          </a>
          {item.source && <span className="text-muted"> · {item.source}</span>}
        </li>
      ))}
    </ul>
  );
}

function Sheet({ module }: { module: ModuleDetail }) {
  const topics = topicsOf(module.syllabus);
  const { progress } = module;
  const actions = [
    ...(module.simulationsAllowed ? ["Generar simulacro"] : []),
  ];

  return (
    <>
      <img
        src={coverSrc(module.cover)}
        alt=""
        className="aspect-[3/1] w-full rounded-md object-cover"
      />
      <h1 className="font-serif text-3xl text-ink">{module.name}</h1>
      {module.residents !== null && (
        <p className="text-xs font-semibold tracking-widest text-muted uppercase">
          {module.published ? "Publicado" : "Borrador"}
        </p>
      )}
      {module.pilotNotice && (
        <p className="rounded-md border border-accent bg-white p-3 text-ink">
          Banco piloto pendiente de revisión docente
        </p>
      )}
      {module.description && <p className="whitespace-pre-line">{module.description}</p>}
      {topics.length > 0 && (
        <Section title="Temario">
          <ul className="list-disc pl-5">
            {topics.map((topic) => (
              <li key={topic}>{topic}</li>
            ))}
          </ul>
        </Section>
      )}
      <div className="flex flex-col gap-1 text-muted">
        {module.courses.length > 0 && <p>{module.courses.map((c) => c.name).join(" · ")}</p>}
        <p>Inicio: {dayLabel(module.startDate)}</p>
        <p>Fecha límite: {dayLabel(module.dueDate)}</p>
        {module.mandatory && <p>Estudio obligatorio</p>}
      </div>
      {progress && (
        <p className="font-medium text-ink">
          Tu avance: {progress.done} de {progress.total} preguntas (
          {progressPercent(progress.done, progress.total)} %)
        </p>
      )}
      {module.overdue && <p className="font-medium text-danger">Fuera de plazo</p>}
      <div className="flex flex-wrap gap-2">
        {progress && (
          <Button asChild>
            <Link to="/modulos/$moduleId/estudio" params={{ moduleId: module.id }}>
              Continuar con el estudio
            </Link>
          </Button>
        )}
        {actions.map((action) => (
          <Button key={action} variant="outline" disabled>
            {action} <span className="text-xs font-normal">Próximamente</span>
          </Button>
        ))}
        {/* Solo quien ve el módulo como residente; el docente entra por el banco. */}
        {progress !== null && (
          <Button asChild variant="outline">
            <Link to="/modulos/$moduleId/casos" params={{ moduleId: module.id }}>
              Casos clínicos
            </Link>
          </Button>
        )}
        {module.canReadBank && (
          <Button asChild variant="outline">
            <Link to="/banco/$moduleId" params={{ moduleId: module.id }}>
              Banco de preguntas
            </Link>
          </Button>
        )}
      </div>
      {module.bibliography.length > 0 && (
        <Section title="Bibliografía">
          <Links items={module.bibliography} />
        </Section>
      )}
      {module.activities.length > 0 && (
        <Section title="Otras actividades">
          <Links items={module.activities} />
        </Section>
      )}
      {module.residents && module.residents.length > 0 && (
        <Section title="Destinatarios">
          <ul>
            {module.residents.map((resident) => (
              <li key={resident.membershipId} className="break-words">
                {resident.alias}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function ModulePage() {
  const { moduleId } = moduleRoute.useParams();
  const module = useModule(moduleId);
  const [editing, setEditing] = useState(false);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      {module.error ? (
        <p role="alert" className="text-danger">
          {module.error.message}
        </p>
      ) : !module.data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <>
          <Sheet module={module.data} />
          {module.data.canEdit && (
            <Button className="self-start" onClick={() => setEditing(true)}>
              Configurar módulo
            </Button>
          )}
        </>
      )}
      {editing && <ConfigureModuleDialog moduleId={moduleId} onClose={() => setEditing(false)} />}
    </div>
  );
}

export const moduleRoute = createRoute({
  getParentRoute: () => campusRoute,
  path: "/modulos/$moduleId",
  component: ModulePage,
});

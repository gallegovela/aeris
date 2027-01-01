// Pestañas del banco de un módulo.
import { Link } from "@tanstack/react-router";

const tabClass =
  "border-b-2 border-transparent px-3 py-2 text-muted aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-ink";

const TABS = [
  { id: "questions", label: "Preguntas", to: "/banco/$moduleId" },
  { id: "cases", label: "Casos", to: "/banco/$moduleId/casos" },
] as const;

export function BankTabs({
  moduleId,
  current,
}: {
  moduleId: string;
  current: "questions" | "cases";
}) {
  return (
    <nav aria-label="Contenido del banco" className="flex flex-wrap gap-1 border-b border-line">
      {TABS.map((tab) => (
        <Link
          key={tab.id}
          to={tab.to}
          params={{ moduleId }}
          // Sin esto, «Preguntas» también contaría como actual en «Casos».
          activeOptions={{ exact: true }}
          aria-current={tab.id === current ? "page" : undefined}
          className={tabClass}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

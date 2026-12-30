// Menú lateral. Las opciones sin construir no son enlaces.
import { Link } from "@tanstack/react-router";
import {
  Award,
  BadgeCheck,
  BookOpen,
  ChartColumn,
  ChartLine,
  ClipboardList,
  Hospital,
  House,
  Layers,
  Library,
  type LucideIcon,
  Medal,
  ShieldCheck,
  Timer,
  Trophy,
  Users,
} from "lucide-react";
import type { NavItem, NavItemId, NavSection } from "./nav-items";

const ICONS: Record<NavItemId, LucideIcon> = {
  home: House,
  modules: Layers,
  simulations: Timer,
  "question-bank": ClipboardList,
  library: Library,
  progress: ChartColumn,
  achievements: Award,
  ranking: Trophy,
  courses: BookOpen,
  tracking: ChartLine,
  "achievement-review": BadgeCheck,
  "staff-ranking": Medal,
  profiles: Users,
  hospitals: Hospital,
  "platform-admins": ShieldCheck,
};

const row = "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium";

function Item({ item, onNavigate }: { item: NavItem; onNavigate: (() => void) | undefined }) {
  const Icon = ICONS[item.id];
  const icon = <Icon aria-hidden="true" className="size-4 shrink-0" />;

  if (!item.to) {
    return (
      <span aria-disabled="true" className={`${row} cursor-default text-muted`}>
        {icon}
        <span className="min-w-0 flex-1">{item.label}</span>
        <span className="text-xs font-normal">Próximamente</span>
      </span>
    );
  }
  return (
    <Link
      to={item.to}
      className={row}
      activeProps={{ className: "bg-success-soft text-primary" }}
      inactiveProps={{ className: "text-ink hover:bg-surface" }}
      onClick={() => onNavigate?.()}
    >
      {icon}
      {item.label}
    </Link>
  );
}

export function NavMenu({
  sections,
  onNavigate,
}: {
  sections: NavSection[];
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Principal" className="flex flex-col gap-4">
      {sections.map((section) => (
        <div key={section.id} className="flex flex-col gap-1">
          {section.title && (
            <p className="px-3 text-xs font-semibold tracking-widest text-muted uppercase">
              {section.title}
            </p>
          )}
          <ul className="flex flex-col gap-1">
            {section.items.map((item) => (
              <li key={item.id}>
                <Item item={item} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

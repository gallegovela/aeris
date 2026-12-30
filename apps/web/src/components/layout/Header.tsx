// Barra superior: migas y, en escritorio, hospital y menú de usuario.
import type { MeResponse } from "@aeris/shared";
import { useLocation } from "@tanstack/react-router";
import { ChevronRight, GraduationCap, Menu } from "lucide-react";
import { useState } from "react";
import { HospitalSwitcher } from "./HospitalSwitcher";
import { MobileMenu } from "./MobileMenu";
import { sectionTitle } from "./nav-items";
import { UserMenu } from "./UserMenu";

export function Header({ me }: { me: MeResponse }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = useLocation({ select: (location) => location.pathname });
  const title = sectionTitle(pathname);

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-white px-4">
      <button
        type="button"
        aria-label="Abrir menú"
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        className="rounded-md p-2 text-ink hover:bg-surface desk:hidden"
        onClick={() => setMenuOpen(true)}
      >
        <Menu aria-hidden="true" className="size-5" />
      </button>
      <nav aria-label="Ruta" className="flex min-w-0 items-center gap-2 text-sm">
        <GraduationCap aria-hidden="true" className="size-4 shrink-0 text-accent" />
        <span className="truncate text-muted">Campus docente</span>
        {title && (
          <>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-accent" />
            <span aria-current="page" className="truncate font-semibold text-ink">
              {title}
            </span>
          </>
        )}
      </nav>
      <div className="ml-auto hidden items-center gap-3 desk:flex">
        <HospitalSwitcher me={me} />
        <UserMenu me={me} />
      </div>
      <MobileMenu me={me} open={menuOpen} onClose={() => setMenuOpen(false)} />
    </header>
  );
}

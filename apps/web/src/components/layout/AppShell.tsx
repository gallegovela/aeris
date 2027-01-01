// Armazón del campus: barra lateral, barra superior, contenido y pie.
import type { MeResponse } from "@aeris/shared";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { consultOnly } from "../../lib/roles";
import { Logo } from "../logo";
import { Header } from "./Header";
import { navFor } from "./nav-items";
import { NavMenu } from "./NavMenu";

export function AppShell({ me, children }: { me: MeResponse; children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <div className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-4 overflow-y-auto border-r border-line bg-white p-3 desk:flex">
        <Link to="/inicio" className="self-center border-b border-line pb-4">
          <Logo />
        </Link>
        <NavMenu sections={navFor(me)} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <Header me={me} />
        <main className="min-w-0 flex-1">
          {consultOnly(me) && (
            <p className="border-b border-line bg-surface px-6 py-2 text-sm font-medium text-ink">
              Solo consulta
            </p>
          )}
          {children}
        </main>
        <footer className="border-t border-line p-4 text-center text-xs text-muted">
          Cirugía General y del Aparato Digestivo
          {me.hospital && ` · ${me.hospital.name}`}
        </footer>
      </div>
    </div>
  );
}

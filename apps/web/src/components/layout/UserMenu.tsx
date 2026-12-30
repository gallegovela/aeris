// Menú de sesión y perfil, con el popover nativo.
import type { MeResponse } from "@aeris/shared";
import { Link, useLocation } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { campusRole, displayName, ROLE_LABELS } from "../../lib/roles";
import { LogoutButton } from "../logout-button";

export function UserMenu({ me }: { me: MeResponse }) {
  const id = useId();
  const popover = useRef<HTMLDivElement>(null);
  const pathname = useLocation({ select: (location) => location.pathname });
  const name = displayName(me);
  const role = campusRole(me);
  const close = () => popover.current?.hidePopover();

  useEffect(() => {
    popover.current?.hidePopover();
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        className="flex h-10 items-center gap-2 rounded-md px-2 text-left hover:bg-surface focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span className="sr-only">Menú de usuario: </span>
        <span className="flex flex-col leading-tight">
          <span className="max-w-48 truncate text-sm font-semibold text-ink">{name}</span>
          {role && <span className="text-xs text-muted">{ROLE_LABELS[role]}</span>}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 text-muted" />
      </button>
      <div
        ref={popover}
        id={id}
        popover="auto"
        className="fixed inset-auto top-14 right-4 m-0 w-56 rounded-md border border-line bg-white p-2 shadow-lg"
      >
        <div className="flex flex-col gap-2">
          <Link
            to="/mi-perfil"
            className="rounded-md px-3 py-2 text-sm font-medium text-ink hover:bg-surface"
            onClick={close}
          >
            Mi perfil
          </Link>
          <LogoutButton />
        </div>
      </div>
    </>
  );
}

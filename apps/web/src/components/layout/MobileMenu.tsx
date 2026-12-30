// Menú móvil con `<dialog>` modal: retiene el foco, se cierra con Escape y lo devuelve.
import type { MeResponse } from "@aeris/shared";
import { Link, useLocation } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { campusRole, displayName, ROLE_LABELS } from "../../lib/roles";
import { LogoutButton } from "../logout-button";
import { HospitalSwitcher } from "./HospitalSwitcher";
import { navFor } from "./nav-items";
import { NavMenu } from "./NavMenu";

export function MobileMenu({
  me,
  open,
  onClose,
}: {
  me: MeResponse;
  open: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = useLocation({ select: (location) => location.pathname });
  const role = campusRole(me);
  const close = () => dialog.current?.close();

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  // Navegar o cambiar de hospital lo cierra.
  useEffect(() => {
    dialog.current?.close();
  }, [pathname, me.hospital?.id]);

  return (
    <dialog
      ref={dialog}
      aria-label="Menú"
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-72 max-w-[85vw] overflow-y-auto bg-white p-4 backdrop:bg-ink/40"
    >
      {open && (
        <div className="flex flex-col gap-4">
          <button
            type="button"
            aria-label="Cerrar menú"
            className="self-end rounded-md p-2 text-ink hover:bg-surface"
            onClick={close}
          >
            <X aria-hidden="true" className="size-5" />
          </button>
          <HospitalSwitcher me={me} />
          <NavMenu sections={navFor(me)} onNavigate={close} />
          <div className="flex flex-col gap-2 border-t border-line pt-4 break-words">
            <p className="font-semibold text-ink">{displayName(me)}</p>
            {role && <p className="text-sm text-muted">{ROLE_LABELS[role]}</p>}
            <Link
              to="/mi-perfil"
              className="rounded-md py-2 text-sm font-medium text-ink underline"
              onClick={close}
            >
              Mi perfil
            </Link>
            <LogoutButton />
          </div>
        </div>
      )}
    </dialog>
  );
}

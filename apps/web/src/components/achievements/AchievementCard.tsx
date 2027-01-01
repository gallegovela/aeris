// Datos de un logro, comunes al listado propio y a la validación.
import { type AchievementRow, CATEGORY_LABELS, STATUS_LABELS } from "@aeris/shared";
import type { ReactNode } from "react";
import { fileUrl } from "../../lib/files";
import { formatDay } from "./view";

type Props = {
  item: AchievementRow;
  /** Quién lo registró, en la validación. */
  owner?: ReactNode;
  /** Botones de la tarjeta. */
  children?: ReactNode;
};

export function AchievementCard({ item, owner, children }: Props) {
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-md border border-line bg-white p-4 break-words">
      {owner}
      <p className="text-xs font-semibold tracking-widest text-muted uppercase">
        {CATEGORY_LABELS[item.category]}
      </p>
      <h2 className="font-serif text-xl text-ink">{item.title}</h2>
      <p className="flex flex-wrap gap-x-3 text-sm text-muted">
        <span>{formatDay(item.doneOn)}</span>
        <span className="font-medium text-ink">{STATUS_LABELS[item.status]}</span>
      </p>
      {item.description && <p className="whitespace-pre-line">{item.description}</p>}
      {item.status === "returned" && item.reviewComment && (
        <p className="rounded-md border border-accent p-3 whitespace-pre-line text-ink">
          Motivo de la devolución: {item.reviewComment}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={fileUrl(item.proofFileId)}
          target="_blank"
          rel="noreferrer"
          className="text-sm font-medium text-primary underline"
        >
          Ver justificante
        </a>
        {children}
      </div>
    </li>
  );
}

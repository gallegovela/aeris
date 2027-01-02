// Una cifra y los contenedores que comparten los paneles.
import type { ReactNode } from "react";

export const card = "min-w-0 rounded-md border border-line bg-white p-4 break-words";

/** Va dentro de un `<dl>`. */
export function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-serif text-2xl text-ink">{value}</dd>
    </div>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">{children}</dl>;
}

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-2">
      <h2 className="font-serif text-2xl text-ink">{title}</h2>
      {children}
    </section>
  );
}

/** «Cargando…» o el error, mientras no haya cifras. */
export function Pending({ error }: { error: Error | null }) {
  if (error) {
    return (
      <p role="alert" className="text-danger">
        {error.message}
      </p>
    );
  }
  return <p className="text-muted">Cargando…</p>;
}

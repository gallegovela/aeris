// Miniatura que se abre a pantalla completa en un `dialog` nativo.
import { type RefObject, useRef, useState } from "react";
import { Button } from "../ui/button";

type ViewProps = {
  src: string;
  alt: string;
  dialogRef: RefObject<HTMLDialogElement | null>;
  zoomed: boolean;
  onToggleZoom: () => void;
};

/** Sin hooks: las pruebas invocan sus `onClick` con un doble del `dialog`. */
export function ImageViewerView({ src, alt, dialogRef, zoomed, onToggleZoom }: ViewProps) {
  return (
    <>
      <button
        type="button"
        aria-label="Ampliar imagen"
        className="rounded-md border border-line focus-visible:outline-2 focus-visible:outline-primary"
        onClick={() => dialogRef.current?.showModal()}
      >
        <img
          src={src}
          alt={alt}
          // Las imágenes por enlace no reciben la dirección del campus.
          referrerPolicy="no-referrer"
          className="max-h-40 max-w-full rounded-md object-contain"
        />
      </button>
      <dialog
        ref={dialogRef}
        aria-label={alt}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-white p-0 open:flex open:flex-col"
      >
        <div className="flex justify-end gap-2 border-b border-line p-3">
          <Button type="button" variant="outline" size="sm" onClick={onToggleZoom}>
            {zoomed ? "Ajustar" : "Acercar"}
          </Button>
          <Button type="button" size="sm" onClick={() => dialogRef.current?.close()}>
            Cerrar
          </Button>
        </div>
        <div className="min-h-0 flex-1 touch-pinch-zoom overflow-auto">
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            // Ampliada: tamaño real con desplazamiento.
            className={zoomed ? "max-w-none" : "size-full object-contain"}
          />
        </div>
      </dialog>
    </>
  );
}

export function ImageViewer({ src, alt }: { src: string; alt: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [zoomed, setZoomed] = useState(false);
  return (
    <ImageViewerView
      src={src}
      alt={alt}
      dialogRef={dialogRef}
      zoomed={zoomed}
      onToggleZoom={() => setZoomed((value) => !value)}
    />
  );
}

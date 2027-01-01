// Cubre: CA-FIL-13
import { IMAGE_PRIVACY_NOTICE, PRIVACY_NOTICE } from "@aeris/shared";
import { Children, createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ImageUpload } from "./ImageUpload";
import { ImageViewer, ImageViewerView } from "./ImageViewer";
import { ProofUpload } from "./ProofUpload";

type Props = { children?: ReactNode; onClick?: () => void; "aria-label"?: string };

/** El `onClick` del elemento con ese nombre accesible o ese texto. */
function clickOf(node: ReactNode, name: string): (() => void) | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<Props>(child)) continue;
    const { props } = child;
    if (props.onClick && (props["aria-label"] === name || props.children === name)) {
      return props.onClick;
    }
    const found = clickOf(props.children, name);
    if (found) return found;
  }
  return undefined;
}

const onChange = () => undefined;

describe("componentes de ficheros", () => {
  it("la subida de imagen muestra los dos avisos", () => {
    const html = renderToStaticMarkup(
      createElement(ImageUpload, { purpose: "question_image", value: null, onChange }),
    );

    expect(html).toContain(PRIVACY_NOTICE);
    expect(html).toContain(IMAGE_PRIVACY_NOTICE);
    expect(html).toContain('type="file"');
  });

  it("la subida de justificante muestra el aviso y el enlace al subido", () => {
    const html = renderToStaticMarkup(createElement(ProofUpload, { value: "abc", onChange }));

    expect(html).toContain(PRIVACY_NOTICE);
    expect(html).toContain("Ver justificante");
    expect(html).toContain('href="/api/files/abc"');
    expect(html).toContain("Quitar");
  });

  it("el visor tiene miniatura, dialog y «Cerrar»", () => {
    const html = renderToStaticMarkup(
      createElement(ImageViewer, { src: "/imagen.png", alt: "Imagen ficticia" }),
    );

    expect(html).toContain('aria-label="Ampliar imagen"');
    expect(html).toContain("<dialog");
    expect(html).toContain("Cerrar");
  });

  // Cubre: CA-BNK-17
  it("las dos imágenes del visor se piden sin referrer", () => {
    const html = renderToStaticMarkup(
      createElement(ImageViewer, { src: "https://example.org/a.png", alt: "Imagen ficticia" }),
    );

    expect(html.match(/<img [^>]*referrerPolicy="no-referrer"/gi)).toHaveLength(2);
  });

  it("«Ampliar imagen» abre el dialog y «Cerrar» lo cierra", () => {
    const dialog = { showModal: vi.fn(), close: vi.fn() };
    const view = ImageViewerView({
      src: "/imagen.png",
      alt: "Imagen ficticia",
      dialogRef: { current: dialog as unknown as HTMLDialogElement },
      zoomed: false,
      onToggleZoom: () => undefined,
    });

    clickOf(view, "Ampliar imagen")?.();
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(dialog.close).not.toHaveBeenCalled();

    clickOf(view, "Cerrar")?.();
    expect(dialog.close).toHaveBeenCalledOnce();
  });
});

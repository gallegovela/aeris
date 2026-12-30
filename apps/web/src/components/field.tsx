// Etiqueta, campo de texto y error de un formulario.
import type { ComponentProps } from "react";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

type FieldProps = ComponentProps<"input"> & { id: string; label: string; error?: string | false };

export function Field({ id, label, error, ...props }: FieldProps) {
  return (
    <>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...props} />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </>
  );
}

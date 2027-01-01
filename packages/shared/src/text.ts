// Texto escrito por el usuario. Las longitudes se miden en puntos de código.
import { z } from "zod";

/** Saltos de línea normalizados, sin espacios sobrantes y sin `\u0000`. */
export const clean = (min: number, max: number, message: string) =>
  z
    .string(message)
    .transform((value) => value.replace(/\r\n?/g, "\n").trim())
    .refine((value) => {
      const { length } = [...value];
      return length >= min && length <= max && !value.includes("\u0000");
    }, message);

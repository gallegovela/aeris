import { cx } from "class-variance-authority";
import type { ComponentProps } from "react";

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cx("text-sm font-medium text-ink", className)} {...props} />;
}

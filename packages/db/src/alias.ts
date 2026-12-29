const MAX = 30;

/** Alias inicial a partir del correo; `taken` contiene los alias ocupados en minúsculas. */
export function defaultAlias(email: string, taken: ReadonlySet<string>): string {
  const local = email.split("@")[0] ?? "";
  let base = local.slice(0, MAX);
  if (base.length < 2) base = `admin-${local}`;

  let alias = base;
  for (let n = 2; taken.has(alias.toLowerCase()); n += 1) {
    const suffix = `-${n}`;
    alias = `${base.slice(0, MAX - suffix.length)}${suffix}`;
  }
  return alias;
}

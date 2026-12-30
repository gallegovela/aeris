import { zodResolver } from "@hookform/resolvers/zod";
import { type MeResponse, type ProfileUpdate, profileUpdateSchema } from "@aeris/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createRoute, Navigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { Field } from "../components/field";
import { Button } from "../components/ui/button";
import { ME_KEY, useMe } from "../hooks/use-me";
import { patchJson } from "../lib/api";
import { FIELD_ERRORS } from "../lib/field-errors";
import { grantLines } from "../lib/grant";
import { rootRoute } from "./root";

/** `aaaa-mm-dd` → `dd/mm/aaaa`. */
const shortDate = (date: string) => date.split("-").reverse().join("/");

function EditForm({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();
  const { account, membership } = me;
  const active = membership?.status === "active" ? membership : null;
  const form = useForm<ProfileUpdate>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      firstName: account.firstName ?? "",
      lastName: account.lastName ?? "",
      ...(active ? { alias: active.alias } : {}),
    },
  });
  const save = useMutation({
    mutationFn: (data: ProfileUpdate) => patchJson("/api/me/profile", data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ME_KEY }),
  });
  const { errors } = form.formState;

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={form.handleSubmit((data) => save.mutate(data))}
      onChange={() => save.reset()}
    >
      <Field
        id="firstName"
        label="Nombre"
        autoComplete="given-name"
        error={errors.firstName && FIELD_ERRORS.firstName}
        {...form.register("firstName")}
      />
      <Field
        id="lastName"
        label="Apellidos"
        autoComplete="family-name"
        error={errors.lastName && FIELD_ERRORS.lastName}
        {...form.register("lastName")}
      />
      {active && (
        <Field
          id="alias"
          label="Alias"
          autoComplete="nickname"
          error={errors.alias && FIELD_ERRORS.alias}
          {...form.register("alias")}
        />
      )}
      {save.error && (
        <p role="alert" className="text-sm text-danger">
          {save.error.message}
        </p>
      )}
      {save.isSuccess && (
        <p role="status" className="rounded-md bg-success-soft p-2 text-sm">
          Datos guardados.
        </p>
      )}
      <Button type="submit" disabled={save.isPending}>
        Guardar
      </Button>
    </form>
  );
}

function ReadOnly({ me }: { me: MeResponse }) {
  const { account, hospital, membership } = me;
  const lines = membership ? grantLines(membership.isAdmin, membership.enrollments) : [];
  const dates = [...new Set(membership?.enrollments.flatMap((e) => e.joinDate ?? []))];

  return (
    <section className="flex flex-col gap-1 rounded-md border border-line bg-white p-4 break-words">
      <p>{account.email}</p>
      {hospital && <p>{hospital.name}</p>}
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {dates.map((date) => (
        <p key={date}>Incorporación: {shortDate(date)}</p>
      ))}
    </section>
  );
}

function MyProfilePage() {
  const me = useMe();

  if (me.data === null) return <Navigate to="/acceso" />;

  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Mi perfil</h1>
      {me.isPending && <p className="text-muted">Cargando…</p>}
      {me.isError && (
        <p role="alert" className="text-danger">
          {me.error.message}
        </p>
      )}
      {me.data && (
        <>
          <ReadOnly me={me.data} />
          <EditForm key={me.data.membership?.id ?? "none"} me={me.data} />
        </>
      )}
    </main>
  );
}

export const myProfileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mi-perfil",
  component: MyProfilePage,
});

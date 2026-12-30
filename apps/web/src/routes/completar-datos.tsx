import { zodResolver } from "@hookform/resolvers/zod";
import { type MeResponse, type ProfileUpdate, profileUpdateSchema } from "@aeris/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { Field } from "../components/field";
import { LogoutButton } from "../components/logout-button";
import { Button } from "../components/ui/button";
import { ME_KEY, useMe } from "../hooks/use-me";
import { patchJson } from "../lib/api";
import { FIELD_ERRORS } from "../lib/field-errors";
import { rootRoute } from "./root";

function NamesForm({ account }: { account: MeResponse["account"] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const form = useForm<ProfileUpdate>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: { firstName: account.firstName ?? "", lastName: account.lastName ?? "" },
  });
  const save = useMutation({
    mutationFn: (data: ProfileUpdate) => patchJson("/api/me/profile", data),
    onSuccess: async () => {
      // Antes de salir: con los datos antiguos se volvería aquí.
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      await navigate({ to: "/inicio" });
    },
  });
  const { errors } = form.formState;

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={form.handleSubmit((data) => save.mutate(data))}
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
      {save.error && (
        <p role="alert" className="text-sm text-danger">
          {save.error.message}
        </p>
      )}
      <Button type="submit" disabled={save.isPending}>
        Guardar
      </Button>
    </form>
  );
}

function CompleteDataPage() {
  const me = useMe();

  if (me.data === null) return <Navigate to="/acceso" />;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Completa tus datos</h1>
      {me.isPending && <p className="text-muted">Cargando…</p>}
      {me.isError && (
        <p role="alert" className="text-danger">
          {me.error.message}
        </p>
      )}
      {me.data && (
        <>
          <NamesForm account={me.data.account} />
          <LogoutButton />
        </>
      )}
    </main>
  );
}

export const completeDataRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/completar-datos",
  component: CompleteDataPage,
});

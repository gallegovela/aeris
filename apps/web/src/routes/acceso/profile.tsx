import { zodResolver } from "@hookform/resolvers/zod";
import { type AcceptInvitation, acceptInvitationSchema, type MeResponse } from "@aeris/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import type { ChangeEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Field } from "../../components/field";
import { LogoutButton } from "../../components/logout-button";
import { Button } from "../../components/ui/button";
import { fieldClass } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { ME_KEY, useMe } from "../../hooks/use-me";
import { ApiError, postJson } from "../../lib/api";
import { FIELD_ERRORS } from "../../lib/field-errors";
import { grantLines } from "../../lib/grant";
import { rootRoute } from "../root";

function ProfileForm({ me }: { me: MeResponse }) {
  const { invitations, account } = me;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const form = useForm<AcceptInvitation>({
    resolver: zodResolver(acceptInvitationSchema),
    defaultValues: {
      hospitalId: invitations[0]?.hospitalId,
      alias: invitations[0]?.alias ?? "",
      firstName: account.firstName ?? "",
      lastName: account.lastName ?? "",
    },
  });
  const hospitalId = useWatch({ control: form.control, name: "hospitalId" });
  const selected = invitations.find((i) => i.hospitalId === hospitalId) ?? invitations[0];
  const send = useMutation({
    mutationFn: (data: AcceptInvitation) => postJson("/api/memberships/accept", data),
    onSuccess: async () => {
      await queryClient.resetQueries({ queryKey: ME_KEY });
      await navigate({ to: "/inicio" });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 401) await navigate({ to: "/acceso" });
    },
  });
  const { errors } = form.formState;

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={form.handleSubmit((data) => send.mutate(data))}
    >
      {invitations.length > 1 ? (
        <>
          <Label htmlFor="hospitalId">Hospital</Label>
          <select
            id="hospitalId"
            className={fieldClass}
            {...form.register("hospitalId", {
              // Cada invitación propone su alias.
              onChange: (event: ChangeEvent<HTMLSelectElement>) => {
                const next = invitations.find((i) => i.hospitalId === event.target.value);
                form.setValue("alias", next?.alias ?? "");
              },
            })}
          >
            {invitations.map((h) => (
              <option key={h.hospitalId} value={h.hospitalId}>
                {h.hospitalName}
              </option>
            ))}
          </select>
        </>
      ) : (
        <p className="font-serif text-xl text-ink">{selected?.hospitalName}</p>
      )}

      {selected && (
        <div>
          <p className="text-muted">Te han invitado como</p>
          {grantLines(selected.isAdmin, selected.courses).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}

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
      <Field
        id="alias"
        label="Alias"
        autoComplete="nickname"
        error={errors.alias && FIELD_ERRORS.alias}
        {...form.register("alias")}
      />

      {send.error && (
        <p role="alert" className="text-sm text-danger">
          {send.error.message}
        </p>
      )}
      <Button type="submit" disabled={send.isPending}>
        Crear mi perfil
      </Button>
    </form>
  );
}

function ProfilePage() {
  const me = useMe();

  if (me.data === null) return <Navigate to="/acceso" />;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="font-serif text-3xl text-ink">Crear mi perfil</h1>
      {me.isPending && <p className="text-muted">Cargando…</p>}
      {me.isError && (
        <p role="alert" className="text-danger">
          {me.error.message}
        </p>
      )}
      {me.data && me.data.invitations.length > 0 && <ProfileForm me={me.data} />}
      {me.data && me.data.invitations.length === 0 && (
        <>
          <p>No tienes ninguna invitación pendiente.</p>
          <Link to="/inicio" className="text-primary underline">
            Volver al inicio
          </Link>
        </>
      )}
      {me.data && <LogoutButton />}
    </main>
  );
}

export const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/acceso/perfil",
  component: ProfilePage,
});

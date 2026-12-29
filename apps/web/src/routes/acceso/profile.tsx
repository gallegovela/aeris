import { zodResolver } from "@hookform/resolvers/zod";
import { type MeResponse, type MembershipRequest, membershipRequestSchema } from "@aeris/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "../../components/ui/button";
import { fieldClass, Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { ME_KEY, useMe } from "../../hooks/use-me";
import { ApiError, postJson } from "../../lib/api";
import { rootRoute } from "../root";

const COURSES = [1, 2, 3, 4, 5];

const optional = <T,>(value: unknown, parse: (value: string) => T) =>
  typeof value === "string" && value !== "" ? parse(value) : undefined;

function ProfileForm({ requestable }: { requestable: MeResponse["requestable"] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const form = useForm<MembershipRequest>({
    resolver: zodResolver(membershipRequestSchema),
    defaultValues: { hospitalId: requestable[0]?.hospitalId, alias: "", role: "resident" },
  });
  const role = useWatch({ control: form.control, name: "role" });
  const send = useMutation({
    mutationFn: (data: MembershipRequest) => postJson("/api/memberships/request", data),
    onSuccess: async () => {
      await queryClient.resetQueries({ queryKey: ME_KEY });
      await navigate({ to: "/" });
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
      {requestable.length > 1 ? (
        <>
          <Label htmlFor="hospitalId">Hospital</Label>
          <select id="hospitalId" className={fieldClass} {...form.register("hospitalId")}>
            {requestable.map((h) => (
              <option key={h.hospitalId} value={h.hospitalId}>
                {h.hospitalName}
              </option>
            ))}
          </select>
        </>
      ) : (
        <p className="font-serif text-xl text-ink">{requestable[0]?.hospitalName}</p>
      )}

      <Label htmlFor="alias">Alias</Label>
      <Input id="alias" autoComplete="nickname" {...form.register("alias")} />
      {errors.alias && (
        <p role="alert" className="text-sm text-danger">
          El alias debe tener entre 2 y 30 caracteres.
        </p>
      )}

      <Label htmlFor="role">Rol</Label>
      <select id="role" className={fieldClass} {...form.register("role")}>
        <option value="resident">Residente</option>
        <option value="tutor">Tutor</option>
      </select>

      {role === "resident" && (
        <>
          <Label htmlFor="course">Curso actual</Label>
          <select
            id="course"
            className={fieldClass}
            {...form.register("course", { setValueAs: (v) => optional(v, Number) })}
          >
            <option value="">Elige tu curso</option>
            {COURSES.map((course) => (
              <option key={course} value={course}>
                R{course}
              </option>
            ))}
          </select>
          {errors.course && (
            <p role="alert" className="text-sm text-danger">
              Elige tu curso.
            </p>
          )}

          <Label htmlFor="joinDate">Fecha de incorporación (opcional)</Label>
          <Input
            id="joinDate"
            type="date"
            {...form.register("joinDate", { setValueAs: (v) => optional(v, String) })}
          />
          {errors.joinDate && (
            <p role="alert" className="text-sm text-danger">
              Revisa la fecha.
            </p>
          )}
        </>
      )}

      {send.error && (
        <p role="alert" className="text-sm text-danger">
          {send.error.message}
        </p>
      )}
      <Button type="submit" disabled={send.isPending}>
        Enviar solicitud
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
      {me.data && me.data.requestable.length > 0 && (
        <ProfileForm requestable={me.data.requestable} />
      )}
      {me.data && me.data.requestable.length === 0 && (
        <>
          <p>No tienes ninguna invitación pendiente.</p>
          <Link to="/" className="text-primary underline">
            Volver al inicio
          </Link>
        </>
      )}
    </main>
  );
}

export const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/acceso/perfil",
  component: ProfilePage,
});

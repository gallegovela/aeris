import { zodResolver } from "@hookform/resolvers/zod";
import { type Invite, type InviteResult, inviteSchema } from "@aeris/shared";
import { useMutation } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { Field } from "../../components/field";
import { Button } from "../../components/ui/button";
import { fieldClass } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { ApiError, postJson } from "../../lib/api";
import { FIELD_ERRORS } from "../../lib/field-errors";

const done = "rounded-md bg-success-soft p-2 text-sm";

const ROLE_OPTIONS = { resident: "Residente", tutor: "Tutor" } as const;

export function InviteForm({
  courseId,
  roles,
  canEnroll,
  onChange,
}: {
  courseId: string;
  /** Lo que el servidor deja conceder, y si deja inscribir (RF-DSH-12). */
  roles: Invite["role"][];
  canEnroll: boolean;
  onChange: () => Promise<void>;
}) {
  const form = useForm<Invite>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: "", alias: "", role: roles[0] },
  });
  const role = useWatch({ control: form.control, name: "role" });
  /** Inscripción directa de quien ya es miembro, con lo que se acaba de enviar. */
  const enroll = useMutation({
    mutationFn: ({ email, role: as, joinDate }: Invite) =>
      postJson(`/api/courses/${courseId}/enrollments`, { email, role: as, joinDate }),
    onSuccess: onChange,
  });
  const send = useMutation({
    mutationFn: (data: Invite) =>
      postJson<InviteResult>(`/api/courses/${courseId}/invitations`, data),
    onMutate: () => enroll.reset(),
    onSuccess: async (_result, data) => {
      form.reset({ email: "", alias: "", role: data.role });
      await onChange();
    },
  });
  const { errors } = form.formState;
  const isMember = send.error instanceof ApiError && send.error.code === "MemberExists";

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={form.handleSubmit((data) => send.mutate(data))}
    >
      <Field
        id="email"
        label="Correo"
        type="email"
        autoComplete="off"
        error={errors.email && FIELD_ERRORS.email}
        {...form.register("email")}
      />
      <Field
        id="alias"
        label="Alias"
        autoComplete="off"
        error={errors.alias && FIELD_ERRORS.alias}
        {...form.register("alias")}
      />
      {roles.length > 1 && (
        <>
          <Label htmlFor="role">Rol</Label>
          <select id="role" className={fieldClass} {...form.register("role")}>
            {roles.map((option) => (
              <option key={option} value={option}>
                {ROLE_OPTIONS[option]}
              </option>
            ))}
          </select>
        </>
      )}
      {role === "resident" && (
        <Field
          id="joinDate"
          label="Fecha de incorporación (opcional)"
          type="date"
          error={errors.joinDate && FIELD_ERRORS.joinDate}
          {...form.register("joinDate", {
            shouldUnregister: true,
            setValueAs: (v: unknown) => (typeof v === "string" && v !== "" ? v : undefined),
          })}
        />
      )}
      <Button type="submit" disabled={send.isPending}>
        Enviar invitación
      </Button>
      {send.data && (
        <p role="status" className={done}>
          {send.data.emailSent
            ? "Invitación enviada."
            : "Invitación creada, pero no se ha podido enviar el correo."}
        </p>
      )}
      {send.error && !enroll.isSuccess && (
        <p role="alert" className="text-sm text-danger">
          {send.error.message}
        </p>
      )}
      {isMember && canEnroll && !enroll.isSuccess && (
        <Button
          type="button"
          variant="outline"
          disabled={enroll.isPending}
          onClick={() => send.variables && enroll.mutate(send.variables)}
        >
          Inscribir en este curso
        </Button>
      )}
      {enroll.isSuccess && (
        <p role="status" className={done}>
          Inscrito en el curso.
        </p>
      )}
      {enroll.error && (
        <p role="alert" className="text-sm text-danger">
          {enroll.error.message}
        </p>
      )}
    </form>
  );
}

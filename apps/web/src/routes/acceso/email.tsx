import { zodResolver } from "@hookform/resolvers/zod";
import { type MagicLinkRequest, magicLinkRequestSchema } from "@aeris/shared";
import { useMutation } from "@tanstack/react-query";
import { createRoute } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { postJson } from "../../lib/api";
import { rootRoute } from "../root";

function EmailPage() {
  const form = useForm<MagicLinkRequest>({
    resolver: zodResolver(magicLinkRequestSchema),
    defaultValues: { email: "" },
  });
  const send = useMutation({
    mutationFn: (data: MagicLinkRequest) => postJson("/api/auth/magic-link", data),
  });
  const invalid = form.formState.errors.email;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 p-6">
      {send.isSuccess ? (
        <>
          <h1 className="font-serif text-3xl text-ink">Revisa tu correo</h1>
          <p>Si tu correo tiene acceso, te hemos enviado un enlace. Caduca en 15 minutos.</p>
        </>
      ) : (
        <>
          <h1 className="font-serif text-3xl text-ink">Entrar al campus</h1>
          <form
            noValidate
            className="flex flex-col gap-3"
            onSubmit={form.handleSubmit((data) => send.mutate(data))}
          >
            <Label htmlFor="email">Correo</Label>
            <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
            {invalid && (
              <p role="alert" className="text-sm text-danger">
                Escribe un correo válido.
              </p>
            )}
            {send.error && (
              <p role="alert" className="text-sm text-danger">
                {send.error.message}
              </p>
            )}
            <Button type="submit" disabled={send.isPending}>
              Enviar enlace
            </Button>
          </form>
        </>
      )}
    </main>
  );
}

export const emailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/acceso",
  component: EmailPage,
});

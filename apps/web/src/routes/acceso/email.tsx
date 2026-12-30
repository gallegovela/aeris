import { zodResolver } from "@hookform/resolvers/zod";
import {
  type AuthProvidersResponse,
  type MagicLinkRequest,
  magicLinkRequestSchema,
  SSO_ERRORS,
  type SsoError,
} from "@aeris/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createRoute } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { apiFetch, postJson } from "../../lib/api";
import { rootRoute } from "../root";

const SSO_MESSAGES: Record<SsoError, string> = {
  cancelado: "Has cancelado el acceso. Puedes volver a intentarlo o entrar con tu correo.",
  sin_correo:
    "No hemos podido confirmar tu correo con ese proveedor. Entra con el enlace por correo.",
  sin_acceso:
    "Esa cuenta no tiene acceso a AERIS. Usa el correo con el que te invitaron o pide el enlace por correo.",
  fallo: "No se ha podido completar el acceso. Vuelve a intentarlo o entra con el enlace por correo.",
  limite: "Demasiados intentos. Inténtalo más tarde.",
};

// Página estática, fuera del enrutador de la aplicación.
const terms = (
  <a className="text-sm underline" href="/condiciones.html">
    Condiciones y privacidad
  </a>
);

function EmailPage() {
  const { error } = emailRoute.useSearch();
  const form = useForm<MagicLinkRequest>({
    resolver: zodResolver(magicLinkRequestSchema),
    defaultValues: { email: "" },
  });
  const send = useMutation({
    mutationFn: (data: MagicLinkRequest) => postJson("/api/auth/magic-link", data),
  });
  // Si falla, no hay botones y el correo funciona igual.
  const external = useQuery({
    queryKey: ["auth-providers"],
    queryFn: () => apiFetch<AuthProvidersResponse>("/api/auth/providers"),
    retry: false,
  });
  const providers = external.data?.providers ?? [];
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
          {error && (
            <p role="alert" className="text-sm text-danger">
              {SSO_MESSAGES[error]}
            </p>
          )}
          {providers.length > 0 && (
            <>
              {providers.map(({ id, label }) => (
                <Button key={id} asChild variant="outline">
                  {/* Navegación completa: la ruta es del servidor. */}
                  <a href={`/api/auth/oidc/${id}/start`}>Continuar con {label}</a>
                </Button>
              ))}
              <p className="text-center text-sm">o</p>
            </>
          )}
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
      {terms}
    </main>
  );
}

export const emailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/acceso",
  validateSearch: (search: Record<string, unknown>): { error?: SsoError } => {
    const error = SSO_ERRORS.find((value) => value === search.error);
    return error ? { error } : {};
  },
  component: EmailPage,
});

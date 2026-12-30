// El enlace no se gasta al abrirlo: solo el botón «Entrar» lo canjea (RF-AUT-11).
import { ERRORS } from "@aeris/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { ME_KEY } from "../../hooks/use-me";
import { ApiError, postJson } from "../../lib/api";
import { rootRoute } from "../root";

function EnterPage() {
  const [token] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get("token"),
  );
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // El token no se queda en la barra ni en el historial.
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  const redeem = useMutation({
    mutationFn: () => postJson("/api/auth/redeem", { token }),
    onSuccess: async () => {
      await queryClient.resetQueries({ queryKey: ME_KEY });
      await navigate({ to: "/inicio" });
    },
  });
  const invalid = !token || (redeem.error instanceof ApiError && redeem.error.status === 400);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 p-6 text-center">
      <h1 className="font-serif text-3xl text-ink">Entrar al campus</h1>
      {invalid ? (
        <>
          <p role="alert" className="text-danger">
            {ERRORS.InvalidToken.message}
          </p>
          <Link to="/acceso" className="text-primary underline">
            Pedir un enlace nuevo
          </Link>
        </>
      ) : (
        <>
          {redeem.error && (
            <p role="alert" className="text-danger">
              {redeem.error.message}
            </p>
          )}
          <Button disabled={redeem.isPending} onClick={() => redeem.mutate()}>
            Entrar
          </Button>
        </>
      )}
    </main>
  );
}

export const enterRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/acceso/entrar",
  component: EnterPage,
});

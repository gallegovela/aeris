import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ME_KEY } from "../hooks/use-me";
import { postJson } from "../lib/api";
import { Button } from "./ui/button";

export function LogoutButton() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const logout = useMutation({
    mutationFn: () => postJson("/api/auth/logout"),
    // Antes de invalidar: así el armazón no salta a `/acceso`.
    onSuccess: () => navigate({ to: "/" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ME_KEY }),
  });

  return (
    <>
      <Button variant="outline" disabled={logout.isPending} onClick={() => logout.mutate()}>
        Cerrar sesión
      </Button>
      {logout.error && (
        <p role="alert" className="text-danger">
          {logout.error.message}
        </p>
      )}
    </>
  );
}

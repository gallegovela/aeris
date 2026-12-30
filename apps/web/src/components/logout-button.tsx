import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ME_KEY } from "../hooks/use-me";
import { postJson } from "../lib/api";
import { Button } from "./ui/button";

export function LogoutButton() {
  const queryClient = useQueryClient();
  const logout = useMutation({
    mutationFn: () => postJson("/api/auth/logout"),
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

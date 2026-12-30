import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { postJson } from "../lib/api";
import { ME_KEY } from "./use-me";

/** Cambiar de hospital lleva a Inicio. */
export function useSwitchHospital() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (hospitalId: string) => postJson("/api/session/switch", { hospitalId }),
    onSuccess: () => navigate({ to: "/inicio" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ME_KEY }),
  });
}

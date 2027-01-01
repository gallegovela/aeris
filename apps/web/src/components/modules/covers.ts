// Las 6 ilustraciones de portada (RF-MOD-03), provisionales.
export const COVERS = [
  { id: 1, label: "Intestino" },
  { id: 2, label: "Instrumental" },
  { id: 3, label: "Tórax" },
  { id: 4, label: "Hígado" },
  { id: 5, label: "Colon" },
  { id: 6, label: "Estómago" },
] as const;

export const coverSrc = (id: number) => `/covers/${id}.svg`;

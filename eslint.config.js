import tseslint from "typescript-eslint";

// Barrera de privacidad (RF-REG-08): quién puede importar lo privado.
const privateSchema = {
  regex: "(^|/)schema/private(\\.js|\\.ts)?$",
  message: "El esquema privado solo lo usan los repositorios de packages/db/src/private.",
};
const privateRepositories = [
  "^@aeris/db/private(/|$)",
  "(^|/)private/[^/]*$",
  "(^|/)private(\\.js)?$",
].map((regex) => ({
  regex,
  message: "Los repositorios privados solo los usan practice, clinical-cases y me.",
}));
const privacyExempt = [
  "packages/db/src/private/**",
  "packages/db/src/testing/**",
  "**/*.test.ts",
  "apps/server/test/**",
];

// Solo reglas de calidad y la barrera de privacidad: el estilo lo decide Prettier.
export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      ".claude/**",
      ".github/**",
      "diseño/**",
      "original/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  ...tseslint.configs.recommended,
  // En flat config el último bloque sustituye las opciones de la regla.
  {
    ignores: privacyExempt,
    rules: {
      "no-restricted-imports": ["error", { patterns: [privateSchema, ...privateRepositories] }],
    },
  },
  {
    files: ["apps/server/src/{practice,clinical-cases,me}/**"],
    ignores: privacyExempt,
    rules: { "no-restricted-imports": ["error", { patterns: [privateSchema] }] },
  },
);

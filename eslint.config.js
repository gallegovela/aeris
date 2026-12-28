import tseslint from "typescript-eslint";

// Solo reglas de calidad: el estilo lo decide Prettier.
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
);

# Diseño técnico · Portada pública

Requisitos: [README](README.md)

## Ficheros

| Ruta | Contenido |
| --- | --- |
| `apps/web/src/routes/index.tsx` | `landingRoute`, `/`, hija de `rootRoute` (sin armazón) |
| `apps/web/src/components/landing/LandingHeader.tsx` | `LandingHeader({ accessTo }: { accessTo: "/acceso" \| "/inicio" })` |
| `apps/web/src/components/landing/Hero.tsx` | `Hero({ cta }: { cta: LandingCta \| undefined })` |
| `apps/web/src/components/landing/HeroArt.tsx` | Ilustración propia: SVG en línea y decorativo (`aria-hidden`) de instrumental quirúrgico y lámpara, con clases `fill-*` / `stroke-*` de los tokens |
| `apps/web/src/components/landing/About.tsx` | `<section id="quienes-somos">` con «Quiénes somos» |
| `apps/web/src/components/landing/landing-cta.ts` | función pura |
| `apps/web/src/content/landing.ts` | textos |
| `apps/web/public/img/aeris.png` | copia binaria (`cp`) de `original/AERIS · Formación quirúrgica para residentes_files/aeris.png`; también lo usa el armazón |

```ts
export type LandingCta = {
  button: { label: "Entrar al campus" | "Crear mi perfil"; to: "/acceso" | "/inicio" | "/acceso/perfil" } | null;
  status: string | null;
};
export function landingCta(me: MeResponse | null): LandingCta;
```

Orden de evaluación: `null` → `/acceso`, sin estado; membresía activa en `memberships` o `platformRoles` con `platform_admin` → `/inicio` + «Sesión iniciada · {rol}» (`campusRole` y `ROLE_LABELS` de `lib/roles.ts`; sin rol, «Sesión iniciada»); `invitations.length > 0` → «Crear mi perfil» + «Sesión iniciada»; resto → `button: null`, «Sesión iniciada · Acceso no disponible».

La página: mientras `useMe()` está pendiente, `cta` es `undefined` (sin botón ni estado); con error, el de visitante. `accessTo` es `/inicio` si hay `me.data`, y `/acceso` en otro caso.

«Quiénes somos» de la cabecera es `<a href="#quienes-somos">`. Como en la captura, «Acceder» lleva el icono `Lock` y el botón «Entrar al campus» el icono `GraduationCap` (`lucide-react`, `aria-hidden`; no cambian el nombre accesible). El *hero* va en dos columnas en `desk:` (texto sobre `bg-success-soft` a la izquierda, `HeroArt` a la derecha) y apilado en móvil. Antetítulo con línea `bg-accent`; «para residentes» en cursiva `text-primary`.

## Textos (`content/landing.ts`)

| Clave | Texto |
| --- | --- |
| `eyebrow` | «Campus docente · Valme» |
| `title`, `titleAccent` | «Formación quirúrgica», «para residentes» (un solo `<h1>`) |
| `subtitle` | «Un espacio para estudiar, resolver casos clínicos y seguir tu evolución durante los cinco años de residencia.» |
| `aboutTitle` | «Quiénes somos» |
| `aboutIntro` | «AERIS es la plataforma docente del **Servicio de Cirugía General y del Aparato Digestivo del Hospital Universitario de Valme**, en Sevilla.» (la parte en negrita, en un campo aparte) |
| `aboutBody` | «Queremos que cada residente llegue a la guardia y al quirófano con una base común de conocimientos y criterio propio. Reunimos preguntas comentadas, bibliografía y casos clínicos para que puedas practicar a tu ritmo y revisar con tus tutores lo que has conseguido cada año.» |
| `organisation` | «Área de Gestión Sanitaria Sur de Sevilla», «Hospital Universitario de Valme», «Servicio de Cirugía General y Digestiva» (en lugar del logotipo) |
| `notice` | «El campus es privado: solo puede entrar quien tiene una cuenta autorizada.» |

## Errores

Sin errores propios; si `/api/me` falla con 5xx se muestra el modo visitante.

## Tests

| CA | Test | Tipo |
| --- | --- | --- |
| CA-POR-02 | `landing-cta.test.ts` (una fila de la tabla por test) | Vitest |
| CA-POR-01, 04 | `e2e/landing.spec.ts` («visitante»: registra las peticiones a `/api/`; en `/`, solo `/api/me` con 401) | Playwright |
| CA-POR-05 | `e2e/landing.spec.ts` («con sesión») | Playwright |
| CA-POR-03 | `e2e/landing.spec.ts` («390:») | Playwright |

## Historial de cambios

- 2026-12-25 — Creado (#2)
- 2026-12-29 — `landingCta` sin pendiente ni rechazado (#13)
- 2026-12-30 — Portada completa: `landingCta`, textos, ilustración propia (#26)
- 2026-12-30 — Revisión del arquitecto: iconos de «Acceder» y «Entrar al campus» (#26)

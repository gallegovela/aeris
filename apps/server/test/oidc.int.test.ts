// Acceso con proveedores externos contra un proveedor simulado.
import { account, hospital, invitation, session } from "@aeris/db";
import { eq, sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { emailFingerprint } from "../src/auth/mail-log.js";
import { createOidcProvider, type ExternalProvider } from "../src/auth/oidc.js";
import { enabledProviders, type ProviderDefinition, PROVIDERS } from "../src/auth/providers.js";
import { OIDC_LIMITS } from "../src/auth/rate-limit.js";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";
import { type FakeOidc, startFakeOidc } from "./support/oidc.js";
import { captureLogs, closedPort } from "./support/smtp.js";

const CLIENT = { clientId: "cliente-ficticio", clientSecret: "secreto-ficticio-del-cliente" };
const ORIGIN = "http://aeris-web:3000";

const fakes: FakeOidc[] = [];
afterEach(async () => {
  await Promise.all(fakes.splice(0).map((fake) => fake.close().catch(() => undefined)));
});

async function fakeProvider(options: { port?: number; discoveryPath?: string } = {}) {
  const fake = await startFakeOidc({ ...CLIENT, ...options });
  fakes.push(fake);
  return fake;
}

/** Una entrada del catálogo apuntada al proveedor simulado. */
function fromCatalog(id: "google" | "linkedin", fake: FakeOidc): ExternalProvider {
  const definition = PROVIDERS.find((candidate) => candidate.id === id);
  if (!definition) throw new Error(`Falta ${id} en el catálogo`);
  return createOidcProvider(
    {
      ...definition,
      ...CLIENT,
      issuer: fake.issuer,
      ...(definition.discoveryUrl ? { discoveryUrl: fake.discoveryUrl } : {}),
    },
    { allowInsecureIssuer: true },
  );
}

const cookieNamed = (setCookies: string[], name: string) =>
  setCookies.find((cookie) => cookie.startsWith(`${name}=`))?.split(";")[0] ?? "";

const startPath = (id: string) => `/api/auth/oidc/${id}/start`;
const callbackPath = (id: string, query = "") => `/api/auth/oidc/${id}/callback${query}`;

/** Inicia el intento y pasa por el proveedor, sin volver todavía a la aplicación. */
async function begin(h: Harness, id = "google") {
  const started = await h.call(startPath(id));
  expect(started.status).toBe(302);
  const flow = cookieNamed(started.setCookies, "aeris_oidc");
  expect(flow).not.toBe("");
  const authorization = new URL(started.location);
  const response = await fetch(authorization, { redirect: "manual" });
  const back = new URL(response.headers.get("location") ?? "");
  expect(back.origin).toBe(ORIGIN);
  expect(back.pathname).toBe(callbackPath(id));
  return { flow, authorization, query: back.searchParams, started };
}

async function finish(h: Harness, id: string, query: URLSearchParams, cookie?: string) {
  const response = await h.call(callbackPath(id, `?${query.toString()}`), { cookie });
  expect(response.status).toBe(302);
  return {
    location: response.location,
    session: cookieNamed(response.setCookies, "aeris_session"),
    setCookies: response.setCookies,
  };
}

async function signInWith(h: Harness, id = "google") {
  const { flow, query } = await begin(h, id);
  return finish(h, id, query, flow);
}

const verified = (email: string) => ({ email, email_verified: true });

const failure = (location = "/acceso?error=fallo") => ({ location, session: "" });

async function counts(h: Harness) {
  const [accounts, sessions] = await Promise.all([
    h.db.select().from(account),
    h.db.select().from(session),
  ]);
  return { accounts: accounts.length, sessions: sessions.length };
}

async function member(h: Harness) {
  const valme = await h.hospital("valme");
  const email = uniqueEmail("miembro");
  await h.addMember(valme.id, email);
  return { valme, email };
}

describe("acceso con proveedor externo", () => {
  // Cubre: CA-AUT-28
  it("un invitado sin cuenta verificada entra, queda verificado y crea su perfil", async () => {
    const fake = await fakeProvider();
    await withAuth(
      async (h) => {
        const valme = await h.hospital("valme");
        const email = uniqueEmail("invitado");
        await h.invite(valme.id, email);
        fake.setUser(verified(email));

        const result = await signInWith(h);

        expect(result.location).toBe("/inicio");
        const [row] = await h.db
          .select()
          .from(account)
          .where(sql`lower(${account.email}) = ${email}`);
        expect(row?.emailVerifiedAt).not.toBeNull();
        expect((await h.me(result.session)).invitations).toHaveLength(1);
        const accepted = await h.call("/api/memberships/accept", {
          method: "POST",
          cookie: result.session,
          body: {
            hospitalId: valme.id,
            alias: "Invitado",
            firstName: "Nombre",
            lastName: "Ficticio",
          },
        });
        expect(accepted.status).toBe(201);
      },
      { providers: [fromCatalog("google", fake)] },
    );
  });

  // Cubre: CA-AUT-29
  it("un miembro activo ve con Google y LinkedIn lo mismo que con el enlace", async () => {
    const google = await fakeProvider();
    const linkedin = await fakeProvider({ discoveryPath: "/oauth" });
    linkedin.set({ claimsIn: "userinfo" });
    await withAuth(
      async (h) => {
        const { email } = await member(h);
        const byLink = await h.me(await h.signIn(email));

        for (const [id, fake] of [
          ["google", google],
          ["linkedin", linkedin],
        ] as const) {
          fake.setUser(verified(email.toUpperCase()));
          const result = await signInWith(h, id);

          expect(result.location).toBe("/inicio");
          expect(await h.me(result.session)).toEqual(byLink);
        }
      },
      { providers: [fromCatalog("google", google), fromCatalog("linkedin", linkedin)] },
    );
  });

  // Cubre: CA-AUT-29
  it("descubrimiento en subruta: entra solo si el emisor declarado es el configurado", async () => {
    const fake = await fakeProvider({ discoveryPath: "/oauth" });
    const good = fromCatalog("linkedin", fake);
    const wrong = createOidcProvider(
      {
        id: "otro",
        label: "Otro",
        issuer: `${fake.issuer}/oauth`,
        discoveryUrl: fake.discoveryUrl,
        scope: "openid email",
        pkce: false,
        nonce: false,
        ...CLIENT,
      },
      { allowInsecureIssuer: true },
    );
    await withAuth(
      async (h) => {
        const { email } = await member(h);
        fake.setUser(verified(email));

        expect((await signInWith(h, "linkedin")).location).toBe("/inicio");

        const rejected = await h.call(startPath("otro"));
        expect(rejected.location).toBe("/acceso?error=fallo");
        expect(cookieNamed(rejected.setCookies, "aeris_oidc")).toBe("");
      },
      { providers: [good, wrong] },
    );
  });

  it("pide al proveedor lo que corresponde y protege la cookie del intento", async () => {
    const google = await fakeProvider();
    const linkedin = await fakeProvider({ discoveryPath: "/oauth" });
    await withAuth(
      async (h) => {
        const { authorization, started } = await begin(h, "google");
        const sent = authorization.searchParams;
        expect(sent.get("response_type")).toBe("code");
        expect(sent.get("scope")).toBe("openid email");
        expect(sent.get("redirect_uri")).toBe(`${ORIGIN}${callbackPath("google")}`);
        expect(sent.get("prompt")).toBe("select_account");
        expect(sent.get("code_challenge_method")).toBe("S256");
        expect(sent.get("nonce")).toBeTruthy();
        const cookie = started.setCookies.join();
        for (const attribute of ["HttpOnly", "SameSite=Lax", "Path=/api/auth/oidc", "Max-Age=600"]) {
          expect(cookie).toContain(attribute);
        }
        expect(cookie).not.toContain("Secure");

        const other = (await begin(h, "linkedin")).authorization.searchParams;
        for (const name of ["nonce", "code_challenge", "prompt"]) {
          expect(other.has(name)).toBe(false);
        }
      },
      { providers: [fromCatalog("google", google), fromCatalog("linkedin", linkedin)] },
    );
  });

  // Cubre: CA-AUT-30
  it("un correo sin acceso no crea cuenta ni sesión", async () => {
    const fake = await fakeProvider();
    await withAuth(
      async (h) => {
        const valme = await h.hospital("valme");
        const archived = await h.hospital("archivado");
        const unknown = uniqueEmail("nadie");
        const suspended = uniqueEmail("suspendido");
        const revoked = uniqueEmail("retirada");
        const used = uniqueEmail("usada");
        const closed = uniqueEmail("cerrado");
        await h.addMember(valme.id, suspended, { status: "suspended" });
        const revokedId = await h.invite(valme.id, revoked);
        const usedId = await h.invite(valme.id, used);
        await h.addMember(archived.id, closed);
        await h.db
          .update(invitation)
          .set({ revokedAt: h.clock.now })
          .where(eq(invitation.id, revokedId));
        await h.db.update(invitation).set({ usedAt: h.clock.now }).where(eq(invitation.id, usedId));
        await h.db.update(hospital).set({ status: "archived" }).where(eq(hospital.id, archived.id));
        const before = await counts(h);

        for (const email of [unknown, suspended, revoked, used, closed]) {
          fake.setUser(verified(email));
          expect(await signInWith(h)).toMatchObject(failure("/acceso?error=sin_acceso"));
        }

        expect(await counts(h)).toEqual(before);
      },
      { providers: [fromCatalog("google", fake)] },
    );
  });

  // Cubre: CA-AUT-31
  it("con un correo no verificado o ausente no hay sesión", async () => {
    const fake = await fakeProvider();
    await withAuth(
      async (h) => {
        const { email } = await member(h);
        const before = await counts(h);
        const unverified = [
          { email_verified: true },
          { email },
          { email, email_verified: false },
          { email, email_verified: "false" },
        ];
        for (const claimsIn of ["id_token", "userinfo"] as const) {
          fake.set({ claimsIn });
          for (const claims of unverified) {
            fake.setUser(claims);
            expect(await signInWith(h)).toMatchObject(failure("/acceso?error=sin_correo"));
          }
        }
        expect(await counts(h)).toEqual(before);

        fake.setUser({ email, email_verified: "true" });
        expect((await signInWith(h)).location).toBe("/inicio");
      },
      { providers: [fromCatalog("google", fake)] },
    );
  });

  // Cubre: CA-AUT-32
  it("un intercambio no válido no crea sesión", async () => {
    const fake = await fakeProvider();
    const other = await fakeProvider({ discoveryPath: "/oauth" });
    await withAuth(
      async (h) => {
        const { email } = await member(h);
        fake.setUser(verified(email));
        const before = await counts(h);

        // `state`
        const state = await begin(h);
        state.query.set("state", "otro-state");
        expect(await finish(h, "google", state.query, state.flow)).toMatchObject(failure());

        // `nonce`
        for (const nonce of ["wrong", "omit"] as const) {
          fake.set({ nonce });
          expect(await signInWith(h)).toMatchObject(failure());
        }
        fake.set({});

        // PKCE: el código de un intento con el verificador de otro.
        const first = await begin(h);
        const second = await begin(h);
        second.query.set("code", first.query.get("code") ?? "");
        expect(await finish(h, "google", second.query, second.flow)).toMatchObject(failure());

        // Cookie alterada, ausente o de otro proveedor.
        const attempt = await begin(h);
        const altered = attempt.flow.replace("=", "=x");
        for (const cookie of [altered, undefined]) {
          expect(await finish(h, "google", attempt.query, cookie)).toMatchObject(failure());
        }
        expect(await finish(h, "linkedin", attempt.query, attempt.flow)).toMatchObject(failure());

        // Cancelada: la cookie se borra igualmente.
        for (const error of ["access_denied", "user_cancelled_login", "user_cancelled_authorize"]) {
          fake.set({ authorizeError: error });
          const cancelled = await signInWith(h);
          expect(cancelled).toMatchObject(failure("/acceso?error=cancelado"));
          expect(cancelled.setCookies.join()).toMatch(/aeris_oidc=;[^,]*Max-Age=0/);
        }
        fake.set({ authorizeError: "server_error" });
        expect(await signInWith(h)).toMatchObject(failure());
        fake.set({});

        // Caducada.
        const expired = await begin(h);
        h.clock.now = new Date(h.clock.now.getTime() + 600_000);
        expect(await finish(h, "google", expired.query, expired.flow)).toMatchObject(failure());
        expect(await counts(h)).toEqual(before);

        // Repetida con la misma cookie: el código ya está usado.
        const repeated = await begin(h);
        expect((await finish(h, "google", repeated.query, repeated.flow)).location).toBe("/inicio");
        const after = await counts(h);
        expect(await finish(h, "google", repeated.query, repeated.flow)).toMatchObject(failure());
        expect(await counts(h)).toEqual(after);
      },
      { providers: [fromCatalog("google", fake), fromCatalog("linkedin", other)] },
    );
  });

  // Cubre: CA-AUT-34
  it("un proveedor adicional dado de alta por configuración funciona", async () => {
    const fake = await fakeProvider();
    const definition: ProviderDefinition = {
      id: "pruebas",
      label: "Proveedor de pruebas",
      issuer: fake.issuer,
      scope: "openid email",
      pkce: true,
      nonce: true,
    };
    const { providers } = enabledProviders(
      {
        OIDC_PRUEBAS_CLIENT_ID: CLIENT.clientId,
        OIDC_PRUEBAS_CLIENT_SECRET: CLIENT.clientSecret,
      },
      [definition],
    );
    await withAuth(
      async (h) => {
        const { email } = await member(h);
        fake.setUser(verified(email));

        expect((await h.call("/api/auth/providers")).body).toEqual({
          providers: [{ id: "pruebas", label: "Proveedor de pruebas" }],
        });
        const result = await signInWith(h, "pruebas");

        expect(result.location).toBe("/inicio");
        expect((await h.me(result.session)).account.email).toBe(email);
        expect((await h.call(startPath("google"))).status).toBe(404);
      },
      {
        providers: providers.map((provider) =>
          createOidcProvider(provider, { allowInsecureIssuer: true }),
        ),
      },
    );
  });

  // Cubre: CA-AUT-35
  it("el registro queda sin datos personales ni secretos", async () => {
    const fake = await fakeProvider();
    await withAuth(
      async (h) => {
        const { email } = await member(h);
        const unknown = uniqueEmail("nadie");
        const hidden: string[] = [email, unknown, CLIENT.clientSecret];
        const logs = captureLogs();

        async function attempt(claims: Record<string, unknown>) {
          fake.setUser(claims);
          const started = await begin(h);
          const sent = started.authorization.searchParams;
          const code = started.query.get("code");
          hidden.push(...[code, sent.get("state"), sent.get("nonce")].filter((v) => v !== null));
          hidden.push(started.flow.split("=")[1] ?? "");
          const result = await finish(h, "google", started.query, started.flow);
          return { ...started, result };
        }

        try {
          const ok = await attempt(verified(email));
          hidden.push(ok.result.session.split("=")[1] ?? "");
          await attempt(verified(unknown));
          await attempt({ email });
          fake.set({ authorizeError: "access_denied" });
          fake.setUser(verified(email));
          const cancelled = await h.call(startPath("google"));
          const state = new URL(cancelled.location).searchParams.get("state") ?? "";
          hidden.push(state);
          await finish(
            h,
            "google",
            new URLSearchParams({ error: "access_denied", state }),
            cookieNamed(cancelled.setCookies, "aeris_oidc"),
          );
          fake.set({});
          // Canje fallido: la descripción del proveedor cita el correo y el secreto.
          await finish(h, "google", ok.query, ok.flow);
          // Error del proveedor con una descripción indiscreta en la vuelta.
          const failed = await h.call(startPath("google"));
          const failedState = new URL(failed.location).searchParams.get("state") ?? "";
          hidden.push(failedState);
          await finish(
            h,
            "google",
            new URLSearchParams({
              error: email,
              error_description: `${email} ${CLIENT.clientSecret}`,
              state: failedState,
            }),
            cookieNamed(failed.setCookies, "aeris_oidc"),
          );

          const lines = logs.lines().filter((line) => String(line.fields.event).startsWith("sso."));
          expect(lines.map((line) => [line.fields.event, line.fields.reason])).toEqual([
            ["sso.ok", undefined],
            ["sso.rejected", "sin_acceso"],
            ["sso.rejected", "sin_correo"],
            ["sso.rejected", "cancelado"],
            ["sso.failed", undefined],
            ["sso.failed", undefined],
          ]);
          const [okLine, noAccess, noEmail, cancel, exchange, provider] = lines.map(
            (line) => line.fields,
          );
          expect(okLine).toEqual({
            event: "sso.ok",
            provider: "google",
            email: emailFingerprint(email),
          });
          expect(noAccess).toEqual({
            event: "sso.rejected",
            provider: "google",
            reason: "sin_acceso",
            email: emailFingerprint(unknown),
          });
          for (const fields of [noEmail, cancel]) {
            expect(Object.keys(fields ?? {}).sort()).toEqual(["event", "provider", "reason"]);
          }
          for (const fields of [exchange, provider]) {
            expect(Object.keys(fields ?? {}).sort()).toEqual([
              "error",
              "event",
              "provider",
              "stage",
            ]);
          }
          expect(exchange?.error).toMatchObject({
            name: "ResponseBodyError",
            oauthError: "invalid_grant",
          });
          expect(provider?.error).toEqual({ name: "ProviderError", oauthError: "[correo]" });

          const text = JSON.stringify(logs.lines());
          hidden.push(email.split("@")[0] ?? email);
          for (const value of hidden.filter(Boolean)) expect(text).not.toContain(value);
          expect(text).not.toContain("código no válido");
        } finally {
          logs.restore();
        }
      },
      { providers: [fromCatalog("google", fake)] },
    );
  });

  // Cubre: CA-AUT-36
  it("aplica el límite por IP a las tres rutas sin llamar al proveedor", async () => {
    const fake = await fakeProvider();
    await withAuth(
      async (h) => {
        const { email } = await member(h);
        fake.setUser(verified(email));
        const headers = { "x-real-ip": "192.0.2.36" };
        const pending = await begin(h);
        const hits = { ...fake.hits };

        for (let i = 0; i < OIDC_LIMITS.providers; i += 1) {
          expect((await h.call("/api/auth/providers", { headers })).status).toBe(200);
        }
        const listed = await h.call("/api/auth/providers", { headers });
        expect(listed.status).toBe(429);
        expect(listed.body?.error).toBe("RateLimited");

        for (let i = 0; i < OIDC_LIMITS.start; i += 1) {
          const started = await h.call(startPath("google"), { headers });
          expect(started.location.startsWith(fake.issuer)).toBe(true);
        }
        const blocked = await h.call(startPath("google"), { headers });
        expect(blocked.location).toBe("/acceso?error=limite");
        expect(cookieNamed(blocked.setCookies, "aeris_oidc")).toBe("");

        for (let i = 0; i < OIDC_LIMITS.callback; i += 1) {
          const response = await h.call(callbackPath("google"), { headers });
          expect(response.location).toBe("/acceso?error=fallo");
        }
        const callback = await h.call(callbackPath("google", `?${pending.query.toString()}`), {
          headers,
          cookie: pending.flow,
        });
        expect(callback.location).toBe("/acceso?error=limite");
        expect(fake.hits).toEqual(hits);

        // Otra IP no está afectada.
        expect((await h.call("/api/auth/providers")).status).toBe(200);
      },
      { providers: [fromCatalog("google", fake)] },
    );
  });

  // Cubre: CA-AUT-38
  it("un proveedor caído vuelve a /acceso al iniciar y al canjear, y el enlace funciona", async () => {
    const port = await closedPort();
    const provider = createOidcProvider(
      {
        id: "pruebas",
        label: "Proveedor de pruebas",
        issuer: `http://127.0.0.1:${port}`,
        scope: "openid email",
        pkce: true,
        nonce: true,
        ...CLIENT,
      },
      { allowInsecureIssuer: true },
    );
    await withAuth(
      async (h) => {
        const { email } = await member(h);

        const down = await h.call(startPath("pruebas"));
        expect(down.location).toBe("/acceso?error=fallo");
        expect((await h.me(await h.signIn(email))).account.email).toBe(email);

        // Vuelve sin reiniciar la aplicación: un descubrimiento fallido no se guarda.
        const fake = await fakeProvider({ port });
        fake.setUser(verified(email));
        expect((await signInWith(h, "pruebas")).location).toBe("/inicio");

        const pending = await begin(h, "pruebas");
        await fake.close();
        expect(await finish(h, "pruebas", pending.query, pending.flow)).toMatchObject(failure());
      },
      { providers: [provider] },
    );
  });
});

import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(new URL("./test-stack.sh", import.meta.url));
const DB = "DATABASE_URL=postgres://usuario:ficticia@shared-postgres:5432/base-del-entorno";
const BUCKET = "S3_BUCKET=bucket-del-entorno";

let root: string;
let dockerLog: string;
const extraRoots: string[] = [];

/** Checkout mínimo con el script y un `docker` falso. */
function createRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), "aeris-stack-"));
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "bin"));
  copyFileSync(SCRIPT, join(dir, "scripts", "test-stack.sh"));
  // Anota el esquema y los argumentos de cada llamada, responde a la comprobación
  // de salud y puede fallar al borrar el esquema.
  writeFileSync(
    join(dir, "bin", "docker"),
    `#!/bin/sh
echo "[$AERIS_TEST_SCHEMA] $@" >> "${join(dir, "docker.log")}"
case "$*" in
  *curl*) echo '{"status":"ok","db":"up","storage":"up"}' ;;
  *drop-schema*) [ -z "\${FAIL_DROP:-}" ] || exit 1 ;;
esac
`,
  );
  chmodSync(join(dir, "bin", "docker"), 0o755);
  return dir;
}

beforeEach(() => {
  root = createRoot();
  dockerLog = join(root, "docker.log");
});

afterEach(() => {
  for (const dir of [root, ...extraRoots.splice(0)]) rmSync(dir, { recursive: true, force: true });
});

function stack(args: string[], shell: Record<string, string> = {}, dir = root) {
  return spawnSync("sh", [join(dir, "scripts", "test-stack.sh"), ...args], {
    encoding: "utf8",
    env: { PATH: `${join(dir, "bin")}:${process.env.PATH ?? ""}`, ...shell },
  });
}

function up(envFile?: string[], shell: Record<string, string> = {}, dir = root) {
  if (envFile) writeFileSync(join(dir, ".env"), `${envFile.join("\n")}\n`);
  return stack(["up"], shell, dir);
}

const stateFile = (dir = root) => join(dir, ".test-stack.env");
const schemaOf = (dir = root) =>
  /^AERIS_TEST_SCHEMA=(t_[0-9]{14}_[0-9a-f]{6})\n$/.exec(readFileSync(stateFile(dir), "utf8"))?.[1];
const calls = () => readFileSync(dockerLog, "utf8").trim().split("\n");

function expectRejected(result: ReturnType<typeof up>, message: string) {
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(message);
  expect(existsSync(dockerLog)).toBe(false);
}

// Cubre: CA-PLAT-12
describe("test-stack.sh up", () => {
  it("falla sin .env", () => {
    expectRejected(up(), "Falta .env (plantilla .env.template)");
  });

  it.each([
    ["DATABASE_URL ausente", "DATABASE_URL", [BUCKET]],
    ["DATABASE_URL vacía", "DATABASE_URL", ["DATABASE_URL=", BUCKET]],
    ["S3_BUCKET ausente", "S3_BUCKET", [DB]],
    ['S3_BUCKET=""', "S3_BUCKET", [DB, 'S3_BUCKET=""']],
    ["la última definición vacía", "S3_BUCKET", [DB, BUCKET, "S3_BUCKET="]],
  ])("falla con %s", (_case, key, envFile) => {
    expectRejected(up(envFile), `Falta ${key} en .env`);
  });

  it("no cuenta las variables del shell", () => {
    const result = up(["APP_URL=http://aeris-web:3000"], {
      DATABASE_URL: "postgres://u:p@h:5432/base",
      S3_BUCKET: "cubo",
    });

    expectRejected(result, "Falta DATABASE_URL en .env");
  });

  it("con cualquier base de datos y bucket del .env levanta el entorno", () => {
    const result = up([`export ${DB}?sslmode=disable\r`, `  S3_BUCKET = "cubo-del-entorno"`]);

    expect(result.status).toBe(0);
    expect(readFileSync(dockerLog, "utf8")).toContain(
      "compose -f docker-compose.test.yml up -d --build",
    );
  });
});

// Cubre: CA-PLAT-22
describe("test-stack.sh y el esquema de la ejecución", () => {
  const env = [DB, BUCKET];

  it("genera un esquema distinto en cada checkout y lo pasa a Compose", () => {
    const other = createRoot();
    extraRoots.push(other);

    expect(up(env).status).toBe(0);
    expect(up(env, {}, other).status).toBe(0);

    expect(schemaOf()).toBeDefined();
    expect(schemaOf(other)).toBeDefined();
    expect(schemaOf()).not.toBe(schemaOf(other));
    expect(calls().every((call) => call.startsWith(`[${schemaOf()}] `))).toBe(true);
    expect(readFileSync(dockerLog, "utf8")).toContain("http://aeris-web:3000/api/health");
  });

  it("un segundo up borra el esquema anterior antes de arrancar con otro", () => {
    up(env);
    const previous = schemaOf();
    rmSync(dockerLog);

    expect(up().status).toBe(0);

    expect(schemaOf()).not.toBe(previous);
    expect(calls()[0]).toMatch(new RegExp(`^\\[${previous}\\] .*run --rm --no-deps .*drop-schema`));
    expect(calls()[1]).toBe(`[${schemaOf()}] compose -f docker-compose.test.yml up -d --build`);
  });

  it("down para web, borra el esquema y el fichero", () => {
    up(env);
    const schema = schemaOf();
    rmSync(dockerLog);

    expect(stack(["down"]).status).toBe(0);

    expect(calls()).toEqual([
      `[${schema}] compose -f docker-compose.test.yml stop web`,
      `[${schema}] compose -f docker-compose.test.yml run --rm --no-deps -T tests npx tsx packages/db/src/testing/drop-schema.ts`,
      `[${schema}] compose -f docker-compose.test.yml down`,
    ]);
    expect(existsSync(stateFile())).toBe(false);
  });

  it("si el borrado falla, down para el entorno, conserva el fichero y sale 1", () => {
    up(env);
    const schema = schemaOf();

    const result = stack(["down"], { FAIL_DROP: "1" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`No se ha podido borrar el esquema ${schema}`);
    expect(calls().at(-1)).toContain("down");
    expect(schemaOf()).toBe(schema);
  });

  it("run sin up sale 1 sin llamar a Docker", () => {
    expectRejected(stack(["run", "ls"]), "Ejecuta antes npm run test:stack:up");
  });

  it.each(["down", "logs"])("%s sin fichero usa un nombre nulo y no borra nada", (action) => {
    expect(stack([action]).status).toBe(0);

    expect(calls()).toEqual([
      `[t_00000000000000_000000] compose -f docker-compose.test.yml ${action}`,
    ]);
  });
});

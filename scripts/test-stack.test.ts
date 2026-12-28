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
const DB = "DATABASE_URL=postgres://aeris_test:ficticia@shared-postgres:5432/aeris_test";
const BUCKET = "S3_BUCKET=aeris-test";

let root: string;
let dockerLog: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "aeris-stack-"));
  dockerLog = join(root, "docker.log");
  mkdirSync(join(root, "scripts"));
  mkdirSync(join(root, "bin"));
  copyFileSync(SCRIPT, join(root, "scripts", "test-stack.sh"));
  // `docker` falso: anota cada llamada y responde a la comprobación de salud.
  writeFileSync(
    join(root, "bin", "docker"),
    `#!/bin/sh
echo "$@" >> "${dockerLog}"
case "$*" in *curl*) echo '{"status":"ok","db":"up","storage":"up"}' ;; esac
`,
  );
  chmodSync(join(root, "bin", "docker"), 0o755);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function up(envFile?: string[], shell: Record<string, string> = {}) {
  if (envFile) writeFileSync(join(root, ".env"), `${envFile.join("\n")}\n`);
  return spawnSync("sh", [join(root, "scripts", "test-stack.sh"), "up"], {
    encoding: "utf8",
    env: { PATH: `${join(root, "bin")}:${process.env.PATH ?? ""}`, ...shell },
  });
}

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

  it("rechaza la base de datos aeris", () => {
    const result = up(["DATABASE_URL=postgres://u:p@shared-postgres:5432/aeris", BUCKET]);

    expectRejected(result, "DATABASE_URL debe apuntar a aeris_test");
  });

  it("rechaza el bucket aeris", () => {
    expectRejected(up([DB, "S3_BUCKET=aeris"]), "S3_BUCKET debe ser aeris-test");
  });

  it("no se deja engañar por variables correctas en el shell", () => {
    const result = up(["DATABASE_URL=postgres://u:p@shared-postgres:5432/aeris", BUCKET], {
      DATABASE_URL: "postgres://aeris_test:p@shared-postgres:5432/aeris_test",
    });

    expectRejected(result, "DATABASE_URL debe apuntar a aeris_test");
  });

  it.each([
    ["DATABASE_URL", "DATABASE_URL=postgres://u:p@h:5432/aeris"],
    ["DATABASE_URL", "export DATABASE_URL=postgres://u:p@h:5432/aeris"],
    ["DATABASE_URL", "  DATABASE_URL = postgres://u:p@h:5432/aeris"],
    ["DATABASE_URL", "DATABASE_URL: postgres://u:p@h:5432/aeris"],
    ["DATABASE_URL", "DATABASE_URL"],
    ["S3_BUCKET", "S3_BUCKET=aeris"],
    ["S3_BUCKET", "export S3_BUCKET=aeris"],
    ["S3_BUCKET", "S3_BUCKET: aeris"],
  ])("rechaza %s duplicada (%s)", (key, duplicate) => {
    expectRejected(up([DB, BUCKET, duplicate]), `${key} está definida más de una vez`);
  });

  it("con un .env válido levanta el entorno", () => {
    const result = up([`${DB}?sslmode=disable\r`, `S3_BUCKET="aeris-test"`]);

    expect(result.status).toBe(0);
    expect(readFileSync(dockerLog, "utf8")).toContain(
      "compose -f docker-compose.test.yml up -d --build",
    );
  });
});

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
    const result = up(["APP_URL=http://web:3000"], {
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

// Sonda de aislamiento: las credenciales de pruebas no deben acceder a producción.
// Ante un error imprime solo un texto fijo y el código, nunca el mensaje ni el objeto.
import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import pg from "pg";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function required(name: string): string {
  return process.env[name] || fail(`Falta la variable ${name}`);
}

function code(error: unknown): string {
  const { code, name } = (error ?? {}) as { code?: unknown; name?: unknown };
  return typeof code === "string" ? code : typeof name === "string" ? name : "desconocido";
}

async function probeDatabase(url: string): Promise<void> {
  let client: pg.Client | undefined;
  try {
    client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 });
    await client.connect();
  } catch (error) {
    if (code(error) === "42501") {
      console.log("permission denied");
      return;
    }
    fail(`Error inesperado en la base de datos de producción: ${code(error)}`);
  }
  await client.end();
  fail("Las credenciales de pruebas acceden a la base de datos de producción");
}

async function probeBucket(client: S3Client, bucket: string): Promise<void> {
  try {
    await client.send(new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 1 }));
  } catch (error) {
    if ((error as { name?: string }).name === "AccessDenied") {
      console.log("AccessDenied");
      return;
    }
    fail(`Error inesperado en el bucket de producción: ${code(error)}`);
  }
  fail("Las claves de pruebas acceden al bucket de producción");
}

/** Usuario de la URL de una variable; el error la nombra sin imprimir su valor. */
function username(name: string): string {
  const url = required(name);
  try {
    return new URL(url).username;
  } catch {
    return fail(`${name} no es una URL válida`);
  }
}

// La sonda debe probar la misma credencial que usan las pruebas.
if (username("PROD_DB_PROBE_URL") !== username("DATABASE_URL")) {
  fail("PROD_DB_PROBE_URL debe usar el mismo usuario que DATABASE_URL");
}

const databaseUrl = required("PROD_DB_PROBE_URL");
const bucket = required("PROD_S3_BUCKET");
const s3 = new S3Client({
  endpoint: required("S3_ENDPOINT"),
  region: required("S3_REGION"),
  forcePathStyle: true,
  credentials: {
    accessKeyId: required("S3_ACCESS_KEY_ID"),
    secretAccessKey: required("S3_SECRET_ACCESS_KEY"),
  },
});

await probeDatabase(databaseUrl);
await probeBucket(s3, bucket);
console.log("ISOLATION OK");

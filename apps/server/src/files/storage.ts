// Almacén de objetos (Garage por S3). Nada fuera de la API llega a él.
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export interface FileStorage {
  put(key: string, data: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
  ping(): Promise<boolean>;
}

export function createS3Storage(cfg: {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}): FileStorage {
  const s3 = new S3Client({
    endpoint: cfg.endpoint,
    region: cfg.region,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
  });
  const Bucket = cfg.bucket;

  return {
    async put(key, data, mime) {
      await s3.send(new PutObjectCommand({ Bucket, Key: key, Body: data, ContentType: mime }));
    },
    async get(key) {
      const { Body } = await s3.send(new GetObjectCommand({ Bucket, Key: key }));
      if (!Body) throw new Error("Objeto sin contenido");
      return Buffer.from(await Body.transformToByteArray());
    },
    async remove(key) {
      await s3.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
    async ping() {
      await s3.send(new HeadBucketCommand({ Bucket }));
      return true;
    },
  };
}

/** Doble en memoria para las pruebas. */
export function createMemoryStorage(): FileStorage & { keys(): string[] } {
  const objects = new Map<string, Buffer>();
  return {
    async put(key, data) {
      objects.set(key, Buffer.from(data));
    },
    async get(key) {
      const data = objects.get(key);
      if (!data) throw new Error("No existe el objeto");
      return Buffer.from(data);
    },
    async remove(key) {
      objects.delete(key);
    },
    async ping() {
      return true;
    },
    keys: () => [...objects.keys()],
  };
}

const unavailable = async (): Promise<never> => {
  throw new Error("No hay almacén de ficheros configurado");
};

/** Sin configuración, toda operación falla: nunca se guarda en memoria por defecto. */
export const UNAVAILABLE_STORAGE: FileStorage = {
  put: unavailable,
  get: unavailable,
  remove: unavailable,
  ping: unavailable,
};

// SP-06 con las librerías directamente (FileStorage llega con `files`).
// Solo datos ficticios; no imprime URLs ni claves.
import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { fileTypeFromBuffer } from "file-type";
import nodemailer from "nodemailer";
import sharp from "sharp";

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"];

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable ${name}`);
  return value;
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
  console.log(`OK: ${message}`);
}

async function isAllowed(content: Buffer): Promise<boolean> {
  const type = await fileTypeFromBuffer(content);
  return type !== undefined && ALLOWED_TYPES.includes(type.mime);
}

async function images(): Promise<Buffer> {
  const original = await sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 0, g: 0, b: 0 } },
  })
    .withExif({ IFD0: { Copyright: "Dato ficticio" } })
    .png()
    .toBuffer();
  assert((await sharp(original).metadata()).exif !== undefined, "el PNG de partida tiene EXIF");

  const processed = await sharp(original).png().toBuffer();
  assert((await sharp(processed).metadata()).exif === undefined, "EXIF eliminado");
  assert(await isAllowed(processed), "PNG aceptado");

  const dicom = Buffer.alloc(256);
  dicom.write("DICM", 128);
  assert(!(await isAllowed(dicom)), "DICOM rechazado");

  return processed;
}

async function storage(content: Buffer): Promise<void> {
  const bucket = required("S3_BUCKET");
  if (bucket !== "aeris-test") throw new Error("S3_BUCKET debe ser aeris-test");
  const s3 = new S3Client({
    endpoint: required("S3_ENDPOINT"),
    region: required("S3_REGION"),
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: required("S3_ACCESS_KEY_ID"),
      secretAccessKey: required("S3_SECRET_ACCESS_KEY"),
    },
  });
  const object = { Bucket: bucket, Key: `spike/sp-06-${randomUUID()}.png` };

  await s3.send(new PutObjectCommand({ ...object, Body: content }));
  try {
    const response = await s3.send(new GetObjectCommand(object));
    const stored = Buffer.from((await response.Body?.transformToByteArray()) ?? []);
    assert(stored.equals(content), "objeto recuperado idéntico");
  } finally {
    await s3.send(new DeleteObjectCommand(object));
  }
}

async function mail(): Promise<void> {
  const smtpUrl = required("SMTP_URL");
  const subject = `SP-06 ${randomUUID()}`;
  await nodemailer.createTransport(smtpUrl).sendMail({
    from: "campus@aeris.example",
    to: "residente@valme.example",
    subject,
    text: "Correo de prueba con datos ficticios.",
  });

  const response = await fetch(`http://${new URL(smtpUrl).hostname}:8025/api/v1/messages`);
  const { messages } = (await response.json()) as { messages: { Subject: string }[] };
  assert(
    messages.some((message) => message.Subject === subject),
    "correo recibido en Mailpit",
  );
}

try {
  await storage(await images());
  await mail();
} catch (error) {
  // Los mensajes de las librerías pueden incluir URLs: solo el nombre o el texto propio.
  const { name, message } = error as Error;
  const own = name === "Error" && /^(Falta|S3_BUCKET|EXIF|PNG|DICOM|objeto|correo|el PNG)/.test(message);
  console.error(`SP-06 ha fallado: ${own ? message : name}`);
  process.exit(1);
}

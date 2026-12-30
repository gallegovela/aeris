import { describe, expect, it } from "vitest";
import {
  addressSecrets,
  describeSmtpUrl,
  diagnose,
  emailFingerprint,
  newRequestId,
  sanitize,
  smtpSecrets,
} from "./mail-log.js";

// Cubre: CA-AUT-22
describe("huella e identificador", () => {
  it("la huella no depende de las mayúsculas y tiene 8 caracteres", () => {
    expect(emailFingerprint("Ana@Example.org")).toBe(emailFingerprint("ana@example.org"));
    expect(emailFingerprint("ana@example.org")).toMatch(/^[0-9a-f]{8}$/);
  });

  it("cada solicitud tiene un identificador distinto", () => {
    expect(newRequestId()).toMatch(/^[0-9a-f]{16}$/);
    expect(newRequestId()).not.toBe(newRequestId());
  });
});

// Cubre: CA-AUT-26
describe("resumen de SMTP_URL", () => {
  it("resume una URL válida sin credenciales en el resultado", () => {
    expect(describeSmtpUrl("smtp://usuario:clave@smtp.example.org:2525")).toEqual({
      parsed: true,
      host: "smtp.example.org",
      port: 2525,
      secure: false,
      hasCredentials: true,
    });
  });

  it.each([
    ["smtp://smtp.example.org", 587, false],
    ["smtps://smtp.example.org", 465, true],
    ["smtp://smtp.example.org?secure=true", 465, true],
    ["smtps://smtp.example.org:2465", 2465, true],
  ])("puerto y TLS de %s", (url, port, secure) => {
    expect(describeSmtpUrl(url)).toMatchObject({ port, secure, hasCredentials: false });
  });

  it.each(["", "no es una url", "http://smtp.example.org", "smtp:usuario@smtp.example.org"])(
    "no interpreta %j",
    (url) => {
      expect(describeSmtpUrl(url)).toEqual({ parsed: false });
    },
  );

  it.each(["P@ss#1", "P@ss/1"])("no se fía de la contraseña sin codificar %s", (password) => {
    const url = `smtp://usuario:${password}@smtp.example.org:587`;

    expect(describeSmtpUrl(url)).toEqual({ parsed: false });
    expect(smtpSecrets(url)).toEqual(expect.arrayContaining([url, "usuario", password]));
  });

  it("los secretos van codificados y decodificados, y se descartan los muy cortos", () => {
    const url = "smtp://usuario%40example.org:cl%23ve@smtp.example.org";

    expect(smtpSecrets(url)).toEqual(
      expect.arrayContaining([
        url,
        "usuario%40example.org",
        "usuario@example.org",
        "cl%23ve",
        "cl#ve",
      ]),
    );
    expect(smtpSecrets("smtp://ab:cd@smtp.example.org")).toEqual([
      "smtp://ab:cd@smtp.example.org",
    ]);
  });
});

// Cubre: CA-AUT-26
describe("saneado", () => {
  it("oculta direcciones, URL, tokens, usuario y contraseña", () => {
    const secrets = smtpSecrets("smtp://usuario-ficticio:clave-ficticia@smtp.example.org");
    const text = sanitize(
      "550 <ana@example.org> USUARIO-FICTICIO clave-ficticia\r\n  ver " +
        "http://aeris-web:3000/acceso/entrar#token=abc token=abc " +
        "0123456789012345678901234567890123456789",
      secrets,
    );

    expect(text).toBe(
      "550 <[correo]> [oculto] [oculto] ver [url] token=[oculto] [oculto]",
    );
  });

  it("recorta a 300 caracteres después de ocultar", () => {
    const text = sanitize(`${"a ".repeat(146)}clave-ficticia fin`, ["clave-ficticia"]);

    expect(text).toHaveLength(300);
    expect(text).not.toContain("clave");
  });

  it("oculta la parte local de la dirección", () => {
    const secrets = addressSecrets("juan.perez@example.org");

    expect(sanitize("user juan.perez unknown", secrets)).toBe("user [oculto] unknown");
  });

  it("no oculta una parte local de menos de 3 caracteres", () => {
    expect(addressSecrets("ab@example.org")).toEqual(["ab@example.org"]);
  });
});

// Cubre: CA-AUT-25, CA-AUT-26
describe("diagnóstico del error", () => {
  const smtpError = () =>
    Object.assign(new Error("Can't send mail", { cause: new Error("otra cosa") }), {
      code: "EENVELOPE",
      command: "RCPT TO",
      responseCode: 550,
      response: "550 5.1.1 ana@example.org rechazado",
      rejected: ["ana@example.org"],
    });

  it("de un error de Nodemailer conserva código, orden y respuesta aunque tenga causa", () => {
    expect(diagnose(smtpError())).toEqual({
      name: "Error",
      code: "EENVELOPE",
      command: "RCPT TO",
      responseCode: 550,
      message: "550 5.1.1 [correo] rechazado",
    });
  });

  it("con omitMessage no incluye el texto", () => {
    expect(diagnose(smtpError(), [], { omitMessage: true })).toEqual({
      name: "Error",
      code: "EENVELOPE",
      command: "RCPT TO",
      responseCode: 550,
    });
  });

  const queryError = (cause?: Error) =>
    Object.assign(new Error("Failed query: insert into … params: ana@example.org", { cause }), {
      query: "insert into …",
      params: ["ana@example.org"],
    });

  it("de un error de consulta usa la causa", () => {
    const cause = Object.assign(new Error('relation "magic_link" does not exist'), {
      code: "42P01",
    });

    expect(diagnose(queryError(cause))).toEqual({
      name: "Error",
      code: "42P01",
      message: 'relation "magic_link" does not exist',
    });
  });

  it("de un error de consulta sin causa no copia el mensaje", () => {
    expect(diagnose(queryError())).toEqual({ name: "Error" });
  });

  it("de lo que no es un error no copia nada", () => {
    expect(diagnose("ana@example.org")).toEqual({ name: "unknown" });
  });
});

import { createTransport } from "nodemailer";

export interface Mailer {
  sendMagicLink(to: string, url: string): Promise<void>;
}

export function createMailer(options: { smtpUrl: string; from: string }): Mailer {
  const transport = createTransport(options.smtpUrl);
  return {
    async sendMagicLink(to, url) {
      await transport.sendMail({
        from: options.from,
        to,
        subject: "Tu enlace de acceso a AERIS",
        text: [
          "Pulsa este enlace para entrar en AERIS. Caduca en 15 minutos y solo sirve una vez.",
          url,
          "Si no lo has pedido, ignora este correo.",
        ].join("\n\n"),
      });
    },
  };
}

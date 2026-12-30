import { createTransport } from "nodemailer";

export interface MailReceipt {
  messageId?: string;
  response?: string;
}

export interface Mailer {
  sendMagicLink(to: string, url: string): Promise<MailReceipt>;
  sendInvitation(to: string, input: { url: string; hospitalName: string }): Promise<MailReceipt>;
}

export interface SmtpMailer extends Mailer {
  verify(): Promise<void>;
}

export function createMailer(options: { smtpUrl: string; from: string }): SmtpMailer {
  const transport = createTransport(options.smtpUrl);
  return {
    async sendMagicLink(to, url) {
      const { messageId, response } = await transport.sendMail({
        from: options.from,
        to,
        subject: "Tu enlace de acceso a AERIS",
        text: [
          "Pulsa este enlace para entrar en AERIS. Caduca en 15 minutos y solo sirve una vez.",
          url,
          "Si no lo has pedido, ignora este correo.",
        ].join("\n\n"),
      });
      return { messageId, response };
    },
    // Sin token, alias ni curso.
    async sendInvitation(to, { url, hospitalName }) {
      const { messageId, response } = await transport.sendMail({
        from: options.from,
        to,
        subject: "Te han invitado a AERIS",
        text: [
          `Te han invitado al campus AERIS de ${hospitalName}.`,
          "Entra con este correo desde:",
          url,
          "Si no esperabas esta invitación, ignora este correo.",
        ].join("\n\n"),
      });
      return { messageId, response };
    },
    async verify() {
      await transport.verify();
    },
  };
}

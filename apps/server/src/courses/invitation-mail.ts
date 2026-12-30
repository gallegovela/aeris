// Aviso de invitación: lleva a la pantalla de acceso. El registro no escribe
// direcciones ni credenciales (auth/design.md §Registro del envío).
import type { AppDeps } from "../app.js";
import {
  addressSecrets,
  diagnose,
  emailFingerprint,
  newRequestId,
  sanitize,
} from "../auth/mail-log.js";
import { logger } from "../logger.js";

const TIMEOUT_MS = 10_000;

export type NoticeDeps = Pick<AppDeps, "mailer" | "appUrl" | "smtpSecrets" | "smtpUnreliable">;

/** `false` si no se ha podido enviar: la invitación ya está creada. No rechaza. */
export async function sendNotice(
  deps: NoticeDeps,
  email: string,
  hospitalName: string,
): Promise<boolean> {
  const address = email.toLowerCase();
  const secrets = [...(deps.smtpSecrets ?? []), ...addressSecrets(address)];
  const trace = { email: emailFingerprint(address), requestId: newRequestId() };
  const started = performance.now();
  const durationMs = () => Math.round(performance.now() - started);
  let timer: NodeJS.Timeout | undefined;
  try {
    const url = `${new URL(deps.appUrl).origin}/acceso`;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Tiempo de espera agotado")), TIMEOUT_MS);
    });
    const { messageId, response } = await Promise.race([
      deps.mailer.sendInvitation(address, { url, hospitalName }),
      timeout,
    ]);
    logger.info(
      {
        event: "mail.invite_accepted",
        ...trace,
        durationMs: durationMs(),
        ...(messageId ? { messageId } : {}),
        ...(response ? { response: sanitize(response, secrets) } : {}),
      },
      "aviso de invitación aceptado por el servidor de correo",
    );
    return true;
  } catch (error) {
    logger.error(
      {
        event: "mail.invite_failed",
        ...trace,
        durationMs: durationMs(),
        error: diagnose(error, secrets, { omitMessage: deps.smtpUnreliable }),
      },
      "no se ha podido enviar el aviso de invitación",
    );
    return false;
  } finally {
    clearTimeout(timer);
  }
}

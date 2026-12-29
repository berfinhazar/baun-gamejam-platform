import { demoEnabled } from "../identity/demo";
import { mailHtml } from "./mail-html";
import { createSmtpTransport } from "./smtp";

export type Mail = { to: string; subject: string; text: string; id?: string };
export type Mailer = { send(mail: Mail): Promise<string | undefined>; close(): void };

/** Carries only a short code, never the provider's reply, so addresses and keys stay out of logs. */
export class DeliveryError extends Error {}

export function deliveryError(error: unknown) {
  return error instanceof DeliveryError ? error.message : "DELIVERY_FAILED";
}

// Render's free plan blocks the SMTP ports, so the HTTPS API is used whenever its key is present.
function httpMailer(key: string, from: string): Mailer {
  return {
    async send({ to, subject, text }) {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15_000),
        headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ sender: { email: from, name: "BAÜN Game Jam" }, to: [{ email: to }], subject, textContent: text, htmlContent: mailHtml(text) }),
      }).catch(() => { throw new DeliveryError("HTTP_UNREACHABLE"); });
      if (!response.ok) throw new DeliveryError("HTTP_" + response.status);
      const result = await response.json().catch(() => null);
      return typeof result?.messageId === "string" ? result.messageId : undefined;
    },
    close() {},
  };
}

function smtpMailer(url: string, from: string): Mailer {
  const transport = createSmtpTransport(url);
  return {
    async send({ to, subject, text, id }) {
      const result = await transport.sendMail({
        from, to: { name: "", address: to }, subject, text, html: mailHtml(text), ...(id ? { messageId: `<${id}@gamejam>` } : {}),
      }).catch(() => { throw new DeliveryError("SMTP_DELIVERY_FAILED"); });
      if (!result.accepted.length) throw new DeliveryError("SMTP_REJECTED");
      return result.messageId;
    },
    close() { transport.close(); },
  };
}

/** Returns null while no sender is configured. */
export function createMailer(): Mailer | null {
  const env = process.env;
  const [from, url] = demoEnabled() ? [env.COURSE_SMTP_FROM, env.COURSE_SMTP_URL] : [env.SMTP_FROM, env.SMTP_URL];
  if (!from) return null;
  if (env.BREVO_API_KEY) return httpMailer(env.BREVO_API_KEY, from);
  return url ? smtpMailer(url, from) : null;
}

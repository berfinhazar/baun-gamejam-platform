import nodemailer from "nodemailer";

export function createSmtpTransport(url: string) {
  const smtp = new URL(url);
  if (!["smtp:", "smtps:"].includes(smtp.protocol)) throw new Error("SMTP adresi geçersiz.");
  return nodemailer.createTransport({
    host: smtp.hostname, port: Number(smtp.port || (smtp.protocol === "smtps:" ? 465 : 587)),
    secure: smtp.protocol === "smtps:", requireTLS: smtp.protocol === "smtp:",
    ...(smtp.username ? { auth: { user: decodeURIComponent(smtp.username), pass: decodeURIComponent(smtp.password) } } : {}),
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
  });
}

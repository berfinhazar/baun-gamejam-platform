import "dotenv/config";
import { and, asc, count, eq, lte, or } from "drizzle-orm";
import nodemailer from "nodemailer";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { getDb } from "../db/client";
import { applications, emailAttempts, invitations, outboxMessages } from "../db/schema";
import { promoteReserves } from "../modules/admissions/final-list";
import { unseal } from "../modules/delivery/secrets";

const { SMTP_URL, SMTP_FROM } = process.env;
if (!SMTP_URL || !SMTP_FROM) throw new Error("SMTP_URL ve SMTP_FROM gerekli.");
const smtp = new URL(SMTP_URL);
if (!["smtp:", "smtps:"].includes(smtp.protocol)) throw new Error("SMTP adresi geçersiz.");
const transport = nodemailer.createTransport({
  host: smtp.hostname, port: Number(smtp.port || (smtp.protocol === "smtps:" ? 465 : 587)),
  secure: smtp.protocol === "smtps:", requireTLS: smtp.protocol === "smtp:",
  ...(smtp.username ? { auth: { user: decodeURIComponent(smtp.username), pass: decodeURIComponent(smtp.password) } } : {}),
  connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
});
const db = getDb();
const payload = z.object({ subject: z.string().max(300), ciphertext: z.string() });
let stopping = false;
process.on("SIGTERM", () => { stopping = true; });
process.on("SIGINT", () => { stopping = true; });

async function expireInvitations() {
  const now = new Date();
  await db.transaction(async (tx) => {
    const expired = await tx.update(invitations).set({ status: "expired", respondedAt: now })
      .where(and(eq(invitations.status, "pending"), lte(invitations.expiresAt, now)))
      .returning({ applicationId: invitations.applicationId });
    for (const entry of expired) {
      await tx.update(applications).set({ status: "withdrawn" })
        .where(and(eq(applications.id, entry.applicationId), eq(applications.status, "accepted")));
    }
  });
}

async function sendNext() {
  const now = new Date();
  const claimed = await db.transaction(async (tx) => {
    const [message] = await tx.select().from(outboxMessages).where(and(lte(outboxMessages.availableAt, now),
      or(eq(outboxMessages.state, "pending"), eq(outboxMessages.state, "processing"))))
      .orderBy(asc(outboxMessages.availableAt)).limit(1).for("update", { skipLocked: true });
    if (!message) return null;
    const [{ total }] = await tx.select({ total: count() }).from(emailAttempts).where(eq(emailAttempts.messageId, message.id));
    const lease = new Date(now.getTime() + 120_000);
    await tx.update(outboxMessages).set({ state: "processing", availableAt: lease }).where(eq(outboxMessages.id, message.id));
    return { message, lease, attempt: total + 1 };
  });
  if (!claimed) return false;
  const { message, lease, attempt } = claimed;
  let success = false;
  let providerId: string | undefined;
  try {
    const { subject, ciphertext } = payload.parse(message.payload);
    const status = await transport.sendMail({
      from: SMTP_FROM, to: message.recipient, subject, text: unseal(ciphertext, "outbox"),
      messageId: `<${message.id}@gamejam>`,
    });
    success = status.accepted.length > 0;
    providerId = status.messageId;
  } catch {
    success = false;
  }
  await db.transaction(async (tx) => {
    const [updated] = await tx.update(outboxMessages).set({
      state: success ? "sent" : attempt >= 6 ? "failed" : "pending",
      sentAt: success ? new Date() : null,
      availableAt: new Date(Date.now() + 30_000 * 2 ** Math.min(attempt, 6)),
      ...(success ? { payload: {} } : {}),
    }).where(and(eq(outboxMessages.id, message.id), eq(outboxMessages.availableAt, lease))).returning({ id: outboxMessages.id });
    if (updated) await tx.insert(emailAttempts).values({
      eventId: message.eventId, messageId: message.id, attempt, success, providerId,
      errorCode: success ? undefined : "SMTP_DELIVERY_FAILED",
    });
  });
  return true;
}

let lastSweep = 0;
while (!stopping) {
  try {
    if (Date.now() - lastSweep > 60_000) {
      await expireInvitations();
      await promoteReserves();
      lastSweep = Date.now();
    }
    if (!await sendNext()) await sleep(2_000);
  } catch {
    console.error("E-posta kuyruğu işlenemedi; yeniden denenecek.");
    await sleep(5_000);
  }
}
transport.close();
process.exitCode = 0;
(await db.$client.end());

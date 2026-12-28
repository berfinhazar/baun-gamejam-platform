import { setTimeout as sleep } from "node:timers/promises";
import { and, asc, count, eq, exists, like, lte, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/client";
import { applications, emailAttempts, invitations, outboxMessages } from "../../db/schema";
import { promoteReserves } from "../admissions/final-list";
import { demoEnabled } from "../identity/demo";
import { DeliveryError, deliveryError, type Mailer } from "./mailer";
import { unseal } from "./secrets";

type Message = typeof outboxMessages.$inferSelect;
const payload = z.object({ subject: z.string().max(300), ciphertext: z.string() });
const maxAttempts = 6;

export async function expireInvitations() {
  const now = new Date();
  await getDb().transaction(async (tx) => {
    const expired = await tx.update(invitations).set({ status: "expired", respondedAt: now })
      .where(and(eq(invitations.status, "pending"), lte(invitations.expiresAt, now)))
      .returning({ applicationId: invitations.applicationId });
    for (const entry of expired) {
      await tx.update(applications).set({ status: "withdrawn" })
        .where(and(eq(applications.id, entry.applicationId), eq(applications.status, "accepted")));
    }
  });
}

/** Finds the mailbox behind a course alias. Synthetic applicants have none, so their mail goes to the demo inbox. */
async function demoMailbox(message: Message) {
  const [application] = await getDb().select({ name: applications.fullName, address: applications.deliveryCiphertext })
    .from(applications).where(and(eq(applications.eventId, message.eventId), eq(applications.email, message.recipient)));
  if (application?.address) return { to: unseal(application.address, "delivery_address"), note: "" };
  const inbox = process.env.COURSE_MAIL_INBOX;
  if (!inbox) throw new DeliveryError("NO_MAILBOX");
  return { to: inbox, note: `[Kurgu aday: ${application?.name ?? "bilinmiyor"} · ${message.recipient}]\n\n` };
}

/** Visitors of the shared demo can write announcements, which must never reach real people. */
function deliverable() {
  return demoEnabled()
    ? or(...["admission.%", "application.%", "account.%"].map(kind => like(outboxMessages.kind, kind)))
    : undefined;
}

export async function sendNext(mailer: Mailer) {
  const db = getDb();
  const now = new Date();
  const claimed = await db.transaction(async (tx) => {
    const [message] = await tx.select().from(outboxMessages).where(and(lte(outboxMessages.availableAt, now),
      or(eq(outboxMessages.state, "pending"), eq(outboxMessages.state, "processing")), deliverable()))
      .orderBy(asc(outboxMessages.availableAt)).limit(1).for("update", { skipLocked: true });
    if (!message) return null;
    const [{ total }] = await tx.select({ total: count() }).from(emailAttempts).where(eq(emailAttempts.messageId, message.id));
    const lease = new Date(now.getTime() + 120_000);
    await tx.update(outboxMessages).set({ state: "processing", availableAt: lease }).where(eq(outboxMessages.id, message.id));
    return { message, lease, attempt: total + 1 };
  });
  if (!claimed) return false;

  const { message, lease, attempt } = claimed;
  let failure: string | undefined;
  let providerId: string | undefined;
  try {
    const { subject, ciphertext } = payload.parse(message.payload);
    const mailbox = demoEnabled() ? await demoMailbox(message) : { to: message.recipient, note: "" };
    providerId = await mailer.send({ to: mailbox.to, subject, text: mailbox.note + unseal(ciphertext, "outbox"), id: message.id });
  } catch (error) {
    failure = deliveryError(error);
  }
  await db.transaction(async (tx) => {
    const [updated] = await tx.update(outboxMessages).set({
      state: !failure ? "sent" : failure === "NO_MAILBOX" || attempt >= maxAttempts ? "failed" : "pending",
      sentAt: failure ? null : new Date(),
      availableAt: new Date(Date.now() + 30_000 * 2 ** Math.min(attempt, maxAttempts)),
      ...(failure ? {} : { payload: {} }),
    }).where(and(eq(outboxMessages.id, message.id), eq(outboxMessages.availableAt, lease))).returning({ id: outboxMessages.id });
    if (updated) await tx.insert(emailAttempts).values({
      eventId: message.eventId, messageId: message.id, attempt, success: !failure, providerId, errorCode: failure,
    });
  });
  return true;
}

/** Messages that only lacked a mailbox are sent once the demo inbox is configured. */
export async function requeueWithoutMailbox() {
  const db = getDb();
  await db.update(outboxMessages).set({ state: "pending", availableAt: new Date() }).where(and(
    eq(outboxMessages.state, "failed"),
    exists(db.select({ id: emailAttempts.id }).from(emailAttempts).where(and(
      eq(emailAttempts.messageId, outboxMessages.id), eq(emailAttempts.errorCode, "NO_MAILBOX")))),
  ));
}

/** Runs until the signal aborts. Invitations expire on time even while no sender is configured. */
export async function startOutboxWorker(mailer: Mailer | null, signal?: AbortSignal) {
  let lastSweep = 0;
  if (demoEnabled() && process.env.COURSE_MAIL_INBOX) {
    await requeueWithoutMailbox().catch(() => console.error("Bekleyen iletiler yeniden sıraya alınamadı."));
  }
  while (!signal?.aborted) {
    try {
      if (Date.now() - lastSweep > 60_000) {
        await expireInvitations();
        await promoteReserves();
        lastSweep = Date.now();
      }
      if (!mailer || !await sendNext(mailer)) await sleep(2_000);
    } catch {
      console.error("E-posta kuyruğu işlenemedi; yeniden denenecek.");
      await sleep(5_000);
    }
  }
}

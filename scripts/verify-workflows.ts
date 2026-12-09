import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "../src/db/client";
import { attendance, attendanceWindows, certificates, certificateTemplates, eventRoles, events, trainingSessions, users } from "../src/db/schema";
import { checkIn, attendanceUrl } from "../src/modules/operations/service";
import { authSettings } from "../src/modules/identity/auth";

if (process.env.APP_ENV !== "test" || !process.env.DEMO_PASSWORD) throw new Error("Yalnızca sentetik test DB'si ve DEMO_PASSWORD kullanılabilir.");
const { origin } = authSettings();
if (!["localhost", "127.0.0.1"].includes(new URL(origin).hostname)) throw new Error("Test yalnızca yerel sunucuda çalışır.");

const db = getDb();
try {
  const [[participant], [organizer], [outsider]] = await Promise.all(
    ["participant", "organizer", "applicant"].map((role) => db.select().from(users).where(eq(users.email, `${role}@gamejam.example.test`))),
  );
  assert.ok(participant && organizer && outsider, "Önce sentetik seed çalıştırılmalı.");
  const suffix = randomBytes(4).toString("hex");
  const [event] = await db.insert(events).values({
    title: "Sentetik Yoklama ve Belge", slug: `smoke-${suffix}`, year: 2026, location: "Demo",
    description: "Sentetik doğrulama", contactEmail: "info@gamejam.example.test", rules: "", timezone: "Europe/Istanbul", status: "published",
  }).returning();
  await db.insert(eventRoles).values({ eventId: event.id, userId: participant.id, role: "participant" });
  const now = Date.now();
  const [session] = await db.insert(trainingSessions).values({
    eventId: event.id, title: "Sentetik oturum", location: "Demo", description: "Doğrulama",
    startsAt: new Date(now - 120_000), endsAt: new Date(now + 1_200_000), plannedMinutes: 20,
  }).returning();
  const [live, expired] = await db.insert(attendanceWindows).values([
    { eventId: event.id, sessionId: session.id, openedBy: organizer.id, opensAt: new Date(now - 20_000), expiresAt: new Date(now + 600_000) },
    { eventId: event.id, sessionId: session.id, openedBy: organizer.id, opensAt: new Date(now - 50_000), expiresAt: new Date(now - 30_000) },
  ]).returning();
  const signature = (id: string) => attendanceUrl(id).searchParams.get("signature")!;
  await assert.rejects(checkIn(participant.id, live.id, "0".repeat(64)), /bağlantısı geçersiz/);
  await assert.rejects(checkIn(participant.id, expired.id, signature(expired.id)), /süresi açık değil/);
  await assert.rejects(checkIn(outsider.id, live.id, signature(live.id)), /katılımcı değilsin/);
  const attempts = await Promise.allSettled([
    checkIn(participant.id, live.id, signature(live.id)),
    checkIn(participant.id, live.id, signature(live.id)),
  ]);
  assert.equal(attempts.filter(({ status }) => status === "fulfilled").length, 1);
  const marks = await db.select().from(attendance).where(and(eq(attendance.sessionId, session.id), eq(attendance.userId, participant.id)));
  assert.equal(marks.length, 1);
  assert.equal(marks[0].source, "qr");
  console.log("QR: sahte imza, süresi dolmuş bağlantı ve yetkisiz kullanıcı reddedildi. Eşzamanlı isteklerden tek kayıt oluştu.");

  const cookie = async (email: string) => {
    const response = await fetch(origin + "/api/auth/sign-in/email", {
      method: "POST", headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ email, password: process.env.DEMO_PASSWORD }),
    });
    assert.equal(response.status, 204, "Sentetik hesap girişi");
    return response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  };
  const [template] = await db.insert(certificateTemplates).values({
    eventId: event.id, kind: "participant", version: 1, label: "Katılım Sertifikası", layout: {},
  }).returning();
  const [certificate] = await db.insert(certificates).values({
    eventId: event.id, userId: participant.id, templateId: template.id, displayName: "Sentetik Öğrenci",
    verificationCode: randomBytes(18).toString("base64url"),
  }).returning();
  const participantCookie = await cookie(participant.email);
  const otherCookie = await cookie(outsider.email);
  const pdf = await fetch(`${origin}/api/sertifika/${certificate.id}`, { headers: { cookie: participantCookie } });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  assert.equal((await fetch(`${origin}/api/sertifika/${certificate.id}`, { headers: { cookie: otherCookie } })).status, 404);
  const verificationUrl = `${origin}/sertifika/${certificate.verificationCode}`;
  assert.match(await (await fetch(verificationUrl)).text(), /Belge geçerli/);
  await db.update(certificates).set({ revokedAt: new Date(), revokedBy: organizer.id, revocationReason: "Sentetik iptal" })
    .where(eq(certificates.id, certificate.id));
  assert.match(await (await fetch(verificationUrl)).text(), /Belge iptal edilmiş ve geçersiz/);
  assert.equal((await fetch(`${origin}/api/sertifika/${certificate.id}`, { headers: { cookie: participantCookie } })).status, 404);
  console.log("Sertifika: sahibine gerçek PDF üretildi. Başka hesap PDF alamadı. İptal, PDF erişimini ve kamu doğrulamasını değiştirdi.");
} finally {
  await db.$client.end();
}

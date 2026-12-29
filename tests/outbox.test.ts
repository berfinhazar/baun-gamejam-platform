import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema";
import { demoApplicantCount, demoApplicants, demoTranscriptFile, seedDemoApplicants } from "../src/db/demo-applicants";
import { seedDemo } from "../src/db/seed";
import { createMailer, type Mail } from "../src/modules/delivery/mailer";
import { mailHtml } from "../src/modules/delivery/mail-html";
import { requeueWithoutMailbox, sendNext } from "../src/modules/delivery/outbox";
import { seal } from "../src/modules/delivery/secrets";
import { previewSelection } from "../src/modules/admissions/final-list";
import { demoLogin, quickRoles, teacherAccount } from "../src/modules/identity/demo";
import { clientAddress } from "../src/modules/identity/rate-limit";

const client = new PGlite();
const db = drizzle(client);
vi.mock("../src/db/client", () => ({ getDb: () => db }));

const eventId = "c0de0000-0000-4000-8000-000000000100";
const sent: Mail[] = [];
const mailer = { send: async (mail: Mail) => { sent.push(mail); return "id"; }, close() {} };

beforeAll(async () => {
  vi.stubEnv("APP_DATA_KEY", "1".repeat(64)).stubEnv("APP_ENV", "test").stubEnv("DEMO_ACCESS", "true")
    .stubEnv("DEMO_PASSWORD", "fixture").stubEnv("DATABASE_URL", "postgres://localhost/gamejam_demo");
  await migrate(db, { migrationsFolder: "./drizzle" });
  await seedDemo(db, new Date());
});
afterEach(() => { sent.length = 0; vi.unstubAllGlobals(); });
afterAll(async () => { vi.unstubAllEnvs(); await client.close(); });

async function queue(kind: string, recipient: string) {
  const [row] = await db.insert(schema.outboxMessages).values({
    eventId, kind, recipient, dedupeKey: kind + recipient, state: "pending", availableAt: new Date(Date.now() - 1000),
    payload: { subject: "Konu", ciphertext: seal("Gövde", "outbox") },
  }).returning();
  return row.id;
}
const state = async (id: string) =>
  (await db.select().from(schema.outboxMessages).where(eq(schema.outboxMessages.id, id)))[0].state;

it("70 kurgu adayı bir kez ekler ve hepsini puanlamaya hazır bırakır", async () => {
  expect(await seedDemoApplicants(db)).toBe(demoApplicantCount);
  expect(await seedDemoApplicants(db)).toBe(0);
  const rows = await db.select().from(schema.applications).where(eq(schema.applications.eventId, eventId));
  expect(rows).toHaveLength(70);
  expect(rows.every(row => row.email.endsWith(".example.test") && row.id.startsWith("c0de0000-"))).toBe(true);
  for (const value of [
    (person: ReturnType<typeof demoApplicants>[number]) => person.name, person => person.studentNumber, person => person.email,
    person => person.answers.experience, person => person.answers.motivation,
  ] as ((person: ReturnType<typeof demoApplicants>[number]) => string)[]) {
    expect(new Set(demoApplicants().map(value)).size).toBe(70);
  }
  expect(demoApplicants().every(person => !person.github || person.github.startsWith("https://github.com/demo--"))).toBe(true);
  const preview = await previewSelection("c0de0000-0000-4000-8000-000000000002", eventId);
  expect(preview.count).toBe(70);
  expect(preview.blocked.every(row => row.verified)).toBe(true);
});

it("iletileri gerçek adaya veya demo kutusuna gönderir, duyuruları göndermez", async () => {
  const [real, synthetic] = await db.select().from(schema.applications).where(eq(schema.applications.eventId, eventId)).limit(2);
  await db.update(schema.applications).set({ deliveryCiphertext: seal("ogrenci@example.org", "delivery_address") })
    .where(eq(schema.applications.id, real.id));
  const first = await queue("admission.accepted", real.email);
  expect(await sendNext(mailer)).toBe(true);
  expect(sent).toMatchObject([{ to: "ogrenci@example.org", text: "Gövde" }]);
  expect(await state(first)).toBe("sent");

  const second = await queue("admission.accepted", synthetic.email);
  const announcement = await queue("announcement", real.email);
  await sendNext(mailer);
  expect(sent).toHaveLength(1);
  expect(await state(second)).toBe("failed");
  expect(await sendNext(mailer)).toBe(false);
  expect(await state(announcement)).toBe("pending");

  vi.stubEnv("COURSE_MAIL_INBOX", "kutu@example.org");
  await requeueWithoutMailbox();
  await db.update(schema.outboxMessages).set({ availableAt: new Date(Date.now() - 1000) }).where(eq(schema.outboxMessages.id, second));
  await sendNext(mailer);
  expect(sent[1].to).toBe("kutu@example.org");
  expect(sent[1].text).toContain(synthetic.fullName);
  expect(await state(second)).toBe("sent");
});

it("sağlayıcı hatasında iletiyi korur ve anahtarı hata metnine yazmaz", async () => {
  vi.stubEnv("BREVO_API_KEY", "gizli-anahtar").stubEnv("COURSE_SMTP_FROM", "gonderen@example.org");
  const request = vi.fn(async () => new Response("{}", { status: 401 }));
  vi.stubGlobal("fetch", request);
  const [row] = await db.select().from(schema.applications).where(eq(schema.applications.eventId, eventId)).limit(1);
  const id = await queue("admission.result", row.email);
  await sendNext(createMailer()!);
  expect(request).toHaveBeenCalledOnce();
  expect(await state(id)).toBe("pending");
  const [attempt] = await db.select().from(schema.emailAttempts).where(eq(schema.emailAttempts.messageId, id));
  expect(attempt).toMatchObject({ success: false, errorCode: "HTTP_401" });
});

it("hoca kullanıcı adını eşler, yetkili hesapları parolasız açmaz ve sahte IP başlığına güvenmez", () => {
  expect(demoLogin(" Hoca ")).toBe("organizer@gamejam.example.test");
  expect(demoLogin("juror@gamejam.example.test")).toBe("juror@gamejam.example.test");
  expect(demoLogin("Ogrenci@example.org")).toMatch(/^[a-f0-9]{40}@students\.gamejam\.example\.test$/);
  expect(Object.keys(quickRoles)).not.toEqual(expect.arrayContaining(["organizer"]));
  expect(quickRoles).not.toHaveProperty("administrator");
  const headers = new Headers({ "x-forwarded-for": "1.1.1.1", "cf-connecting-ip": "2.2.2.2" });
  expect(clientAddress(headers)).toBe("local");
  vi.stubEnv("RENDER", "true");
  expect(clientAddress(headers)).toBe("2.2.2.2");
});

it("örnek hesabı yalnızca yönetici parolasından farklıysa gösterir", () => {
  expect(teacherAccount()).toBeNull();
  vi.stubEnv("TEACHER_PASSWORD", "fixture");
  expect(teacherAccount()).toBeNull();
  vi.stubEnv("TEACHER_PASSWORD", "baska-parola");
  expect(teacherAccount()).toMatchObject({ login: "hoca", password: "baska-parola" });
  vi.stubEnv("SHOW_TEACHER_ACCOUNT", "false");
  expect(teacherAccount()).toBeNull();
  vi.stubEnv("SHOW_TEACHER_ACCOUNT", "true").stubEnv("APP_ENV", "production");
  expect(teacherAccount()).toBeNull();
});

it("örnek transkripti aynı baytlarla yeniden üretir", async () => {
  const [file] = await db.select().from(schema.files).where(eq(schema.files.storageKey, "demo-transcripts/aday/10005.pdf"));
  const bytes = await demoTranscriptFile(10_005);
  expect(createHash("sha256").update(bytes!).digest("hex")).toBe(file.sha256);
  expect(await demoTranscriptFile(10_071)).toBeNull();
});

it("iletide yalnızca sitenin kendi bağlantılarını düğmeye çevirir", () => {
  vi.stubEnv("BETTER_AUTH_URL", "https://site.example.test");
  const html = mailHtml("Merhaba <b>Ada</b>,\n\nParolanı oluştur.\nhttps://site.example.test/baglanti?purpose=activate&token=abc\n\n"
    + "Giriş yap.\nhttps://site.example.test/panel/davetler\n\nhttps://baska.example.test/panel/davetler");
  expect(html).toContain("Merhaba &lt;b&gt;Ada&lt;/b&gt;,");
  expect(html.match(/href="[^"]+"/g)).toEqual([
    'href="https://site.example.test/baglanti?purpose=activate&amp;token=abc"', 'href="https://site.example.test/panel/davetler"',
  ]);
});

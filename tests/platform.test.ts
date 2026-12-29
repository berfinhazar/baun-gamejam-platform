/** Güvenlik, eş zamanlılık ve zamanlanmış iş testleri. Senaryolar: tests/acceptance.test.ts */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { and, eq, like } from "drizzle-orm";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema";
import { openTestDb, testDb } from "./support/database";
import { form, later, person, signIn, world } from "./support/world";

vi.mock("../src/db/client", async () => ({ getDb: (await import("./support/database")).testDb }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("../src/modules/identity/access", async (original) => ({
  ...await original<object>(), getActor: async () => (await import("./support/world")).currentActor(),
}));

const origin = "https://jam.example.test";
let close: () => Promise<void>;
let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "gamejam-"));
  for (const [key, value] of Object.entries({ BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: "platform-secret-0123456789-0123456789",
    APP_DATA_KEY: "1".repeat(64), APP_ENV: "test", DEMO_ACCESS: "", STORAGE_DIR: folder })) vi.stubEnv(key, value);
  close = await openTestDb();
});
beforeEach(() => signIn(null));
afterAll(async () => { await close?.(); await rm(folder, { recursive: true, force: true }); });

const succeeded = (results: PromiseSettledResult<unknown>[]) => results.filter(({ status }) => status === "fulfilled").length;

it("sayfa yanıtı her istekte yeni nonce taşır ve satır içi betiğe izin vermez", async () => {
  const { proxy } = await import("../src/proxy");
  const policy = () => proxy(new NextRequest(`${origin}/`)).headers.get("content-security-policy")!;
  const [first, second] = [policy(), policy()];
  const scripts = (value: string) => value.split("; ").find((part) => part.startsWith("script-src"))!;
  expect(scripts(first)).toMatch(/'nonce-[A-Za-z0-9+/=]{24}' 'strict-dynamic'$/);
  expect(scripts(first)).not.toMatch(/unsafe/);
  expect(first).not.toBe(second);
  expect(first).toContain("frame-ancestors 'none'");
  expect(first).toContain("object-src 'none'");
});

it("oyun paketinde açılınca büyüyen, aşırı kalabalık ve giriş sayfası olmayan dosyaları reddeder", async () => {
  const { openPackage } = await import("../src/modules/jam/package");
  const pack = (entries: Record<string, Uint8Array>) => zipSync(entries);
  const page = strToU8("<!doctype html>");
  expect(() => openPackage(pack({ "index.html": page, "veri.bin": new Uint8Array(81 * 1024 * 1024) }))).toThrow(/80 MB/);
  expect(() => openPackage(pack(Object.fromEntries([["index.html", page], ...Array.from({ length: 600 }, (_, index) => [`d/${index}.txt`, page])])))).toThrow(/600 dosya/);
  expect(() => openPackage(pack({ "oyun.html": page }))).toThrow(/index\.html/);
  expect(() => openPackage(pack({ "index.html": page, "C:\\x.js": page }))).toThrow(/yolu/);
  expect([...openPackage(pack({ "oyun/index.html": page, "oyun/a.js": page })).keys()].sort()).toEqual(["a.js", "index.html"]);
});

it("materyal türü içerikle eşleşmeli, kota aşımı kaydı ve dosyayı geri alır", async () => {
  const { storeDocument, recordFile, withStoredFiles } = await import("../src/modules/delivery/files");
  const { getObject } = await import("../src/modules/delivery/storage");
  const scene = await world();
  const pdf = (body: string) => new File([body], "ders.pdf", { type: "application/pdf" });
  await expect(storeDocument(pdf("<script>"), scene.eventId)).rejects.toThrow(/eşleşmeli/);
  await expect(storeDocument(new File(["x"], "a.html", { type: "text/html" }), scene.eventId)).rejects.toThrow();
  await testDb().update(schema.storageQuotas).set({ maxBytes: 5n }).where(eq(schema.storageQuotas.eventId, scene.eventId));
  let key = "";
  await expect(withStoredFiles(async (keep) => {
    const stored = await keep(storeDocument(pdf("%PDF-1.7 kurgu"), scene.eventId));
    key = stored.storageKey;
    expect((await getObject(key)).length).toBeGreaterThan(5);
    await testDb().transaction((tx) => recordFile(tx, stored, scene.eventId, scene.organizer.id, "event"));
  })).rejects.toThrow(/kotası/);
  await expect(getObject(key)).rejects.toThrow();
});

it("dosya uç noktası ders materyalini yalnız etkinliğin ilgili kişilerine açar", async () => {
  const { GET } = await import("../src/app/api/dosya/[id]/route");
  const { recordFile, storeDocument } = await import("../src/modules/delivery/files");
  const scene = await world();
  const session = await scene.session(30, 90);
  const stored = await storeDocument(new File(["%PDF-1.7 kurgu"], "x.pdf", { type: "application/pdf" }), scene.eventId);
  const id = await testDb().transaction((tx) => recordFile(tx, stored, scene.eventId, scene.organizer.id, "event"));
  await testDb().insert(schema.trainingMaterials).values({ eventId: scene.eventId, sessionId: session.id, authorId: scene.organizer.id, label: "Sunum", fileId: id });
  const open = async (userId: string | null) => { signIn(userId); return GET(new Request(origin), { params: Promise.resolve({ id }) }); };
  const { user } = await scene.applicant({ confirmed: true });
  const instructor = await person();
  await scene.grant(instructor.id, "instructor");
  expect((await open(null)).status).toBe(404);
  expect((await open((await person()).id)).status).toBe(404);
  expect((await open(instructor.id)).status).toBe(404);
  const response = await open(user.id);
  expect(response.status).toBe(200);
  expect(response.headers.get("content-disposition")).toMatch(/^attachment/);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  await testDb().insert(schema.trainingAssignments).values({ eventId: scene.eventId, sessionId: session.id, instructorId: instructor.id, role: "instructor" });
  expect((await open(instructor.id)).status).toBe(200);
});

it("parola sıfırlama bilinmeyen hesapta sessiz kalır, yeni bağlantı eskisini geçersiz kılar", async () => {
  const { queuePasswordReset } = await import("../src/modules/identity/recovery");
  const { hashPassword } = await import("../src/modules/identity/password");
  const scene = await world();
  expect(await queuePasswordReset(testDb(), "yok@example.test", origin)).toBe(false);
  await testDb().insert(schema.accounts).values({ userId: scene.organizer.id, accountId: scene.organizer.id, providerId: "credential", password: await hashPassword("Kurgu-parola-2026") });
  await queuePasswordReset(testDb(), scene.organizer.email, origin);
  await queuePasswordReset(testDb(), scene.organizer.email, origin, new Date(Date.now() + 1000));
  const tokens = await testDb().select().from(schema.authTokens).where(eq(schema.authTokens.userId, scene.organizer.id));
  expect(tokens.filter(({ consumedAt }) => !consumedAt)).toHaveLength(1);
  const messages = await testDb().select().from(schema.outboxMessages).where(eq(schema.outboxMessages.recipient, scene.organizer.email));
  expect(messages).toHaveLength(2);
  expect(JSON.stringify(messages)).not.toMatch(/token=/);
});

it("eş zamanlı zimmet stoğu, eş zamanlı ayırma salon kapasitesini aşamaz", async () => {
  const { manageResource } = await import("../src/modules/operations/resources");
  const scene = await world();
  const teams = [];
  for (let index = 0; index < 3; index++) teams.push(await scene.team([(await scene.applicant({ confirmed: true })).user.id], `Takım ${index}`));
  const run = (input: Parameters<typeof manageResource>[2]) => manageResource(scene.organizer.id, scene.eventId, input);
  await run({ task: "item", name: "Tablet", quantity: 2, description: "" });
  await run({ task: "workspace", name: "Lab", location: "A1", capacity: 1 });
  const [item] = await testDb().select().from(schema.inventoryItems).where(eq(schema.inventoryItems.eventId, scene.eventId));
  const [space] = await testDb().select().from(schema.workspaces).where(eq(schema.workspaces.eventId, scene.eventId));
  expect(succeeded(await Promise.allSettled(teams.map(({ id }) => run({ task: "lend", inventoryId: item.id, teamId: id, quantity: 1 }))))).toBe(2);
  expect(succeeded(await Promise.allSettled(teams.map(({ id }) => run({ task: "book", workspaceId: space.id, teamId: id, startsAt: later(10), endsAt: later(20) }))))).toBe(1);
  await expect(run({ task: "item", name: "Tablet", quantity: 1, description: "" })).rejects.toThrow(/2 adet/);
});

it("hatırlatma ve duyuru birden çok süreç çalışsa da kişiye bir kez gider", async () => {
  const { publishAnnouncements, sendReminders } = await import("../src/modules/notifications/jobs");
  const scene = await world();
  const { user } = await scene.applicant({ confirmed: true });
  await scene.applicant({ confirmed: true });
  await scene.session(30, 90);
  await testDb().insert(schema.reminderRules).values({ eventId: scene.eventId, triggerKind: "training", minutesBefore: 60, enabled: true });
  const [notice] = await testDb().insert(schema.announcements).values({ eventId: scene.eventId, authorId: scene.organizer.id, title: "Salon değişti", body: "B2",
    publishAt: later(-1), public: false, emailEnabled: true }).returning();
  await testDb().insert(schema.announcementRoles).values({ eventId: scene.eventId, announcementId: notice.id, role: "participant" });
  await Promise.all([sendReminders(), sendReminders(), publishAnnouncements(), publishAnnouncements()]);
  await sendReminders();
  await publishAnnouncements();
  const mine = await testDb().select().from(schema.notifications).where(and(eq(schema.notifications.eventId, scene.eventId), eq(schema.notifications.userId, user.id)));
  expect(mine.map(({ kind }) => kind).sort()).toEqual(["announcement", "reminder.training"]);
  expect(await testDb().select().from(schema.outboxMessages).where(eq(schema.outboxMessages.eventId, scene.eventId))).toHaveLength(4);
});

it("saklama süresi dolunca kişisel veri silinir, süresi dolmayan etkinlik değişmez", async () => {
  const { applyRetention } = await import("../src/modules/privacy/retention");
  const { putObject } = await import("../src/modules/delivery/storage");
  const [old, current] = [await world(), await world()];
  for (const scene of [old, current]) {
    const { file } = await scene.applicant();
    if (scene === old) await putObject(file.storageKey, Buffer.from("%PDF-1.7"), "application/pdf");
    await testDb().insert(schema.retentionPolicies).values([{ eventId: scene.eventId, category: "transcripts", retainDays: 30 }, { eventId: scene.eventId, category: "applicants", retainDays: 30 }]);
  }
  await testDb().update(schema.eventPhases).set({ startsAt: later(-60 * 24 * 50), endsAt: later(-60 * 24 * 40) }).where(eq(schema.eventPhases.eventId, old.eventId));
  await applyRetention();
  await applyRetention();
  const read = async (eventId: string) => (await testDb().select().from(schema.applications).where(eq(schema.applications.eventId, eventId)))[0];
  expect(await read(old.eventId)).toMatchObject({ fullName: "Silinmiş kayıt", phone: "-", classYear: 2 });
  expect((await read(old.eventId)).email).toMatch(/@anonim\.invalid$/);
  expect((await read(current.eventId)).fullName).toBe("Kurgu Aday");
  expect(await testDb().select().from(schema.files).where(and(eq(schema.files.eventId, old.eventId), like(schema.files.storageKey, "transcripts/%")))).toHaveLength(0);
  expect((await old.audit()).filter(({ action }) => action.startsWith("retention."))).toHaveLength(2);
});

it("kişisel veri dökümü komisyon notunu ve başkasının verisini içermez", async () => {
  const { personalExport } = await import("../src/modules/privacy/export");
  const scene = await world();
  const [mine, other] = [await scene.applicant(), await scene.applicant()];
  const text = JSON.stringify(await personalExport(mine.user.id));
  expect(text).toContain(mine.user.email);
  expect(text).not.toContain(other.user.email);
  expect(text).not.toContain(scene.organizer.email);
});

it("ders materyali eklemek için eğitime atanmış olmak gerekir", async () => {
  const { classroomAction } = await import("../src/modules/training/classroom");
  const scene = await world();
  const session = await scene.session(30, 90);
  const { user } = await scene.applicant({ confirmed: true });
  const add = () => classroomAction("", form({ sessionId: session.id, operation: "material", label: "Not", url: "", file: new File(["%PDF-1.7"], "a.pdf", { type: "application/pdf" }) }));
  signIn(user.id);
  expect(await add()).toMatch(/yetkin yok/);
  signIn(scene.organizer.id);
  expect(await add()).toBe("Kayıt tamamlandı.");
});

it("tutar, saat dilimi ve elektronik tablo değerleri kayıpsızdır", async () => {
  const { formatMoney, money } = await import("../src/modules/events/money");
  const { fromLocal, toLocal } = await import("../src/modules/events/time");
  const { workbook } = await import("../src/modules/operations/xlsx");
  expect(money.parse("1250,5")).toBe(125_050n);
  expect(formatMoney(125_050n, "TRY")).toBe("1.250,50 TRY");
  expect(money.safeParse("-3").success).toBe(false);
  expect(fromLocal("2026-07-01T10:00").toISOString()).toBe("2026-07-01T07:00:00.000Z");
  expect(fromLocal("2026-07-01T10:00", "Europe/Berlin").toISOString()).toBe("2026-07-01T08:00:00.000Z");
  expect(toLocal(fromLocal("2026-03-29T03:30", "Europe/Berlin"), "Europe/Berlin")).toBe("2026-03-29T03:30");
  const sheet = strFromU8(unzipSync(workbook("Rapor", [["Ad", "Puan"], ["=CMD()<&>", 5]], [20, 10]))["xl/worksheets/sheet1.xml"]);
  expect(sheet).toContain("=CMD()&lt;&amp;&gt;</t>");
  expect(sheet).not.toContain("<f>");
});

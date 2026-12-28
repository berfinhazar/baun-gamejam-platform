/**
 * Ödev belgesinin 26. bölümündeki 24 kritik kabul senaryosu.
 * TEST_DATABASE_URL verildiğinde eş zamanlı adımlar gerçek PostgreSQL bağlantılarıyla yarışır.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { and, count, eq, isNull } from "drizzle-orm";
import { zipSync, strToU8 } from "fflate";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema";
import { testDb, openTestDb } from "./support/database";
import { currentActor, form, later, person, signIn, world } from "./support/world";

vi.mock("../src/db/client", async () => ({ getDb: (await import("./support/database")).testDb }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("../src/modules/identity/access", async (original) => ({
  ...await original<object>(), getActor: async () => (await import("./support/world")).currentActor(),
}));

const origin = "https://jam.example.test";
let close: () => Promise<void>;
let storageRoot: string;
beforeAll(async () => {
  storageRoot = await mkdtemp(join(tmpdir(), "gamejam-"));
  vi.stubEnv("BETTER_AUTH_URL", origin);
  vi.stubEnv("BETTER_AUTH_SECRET", "acceptance-secret-0123456789-0123456789");
  vi.stubEnv("APP_DATA_KEY", "1".repeat(64));
  vi.stubEnv("APP_ENV", "test");
  vi.stubEnv("DEMO_ACCESS", "");
  vi.stubEnv("STORAGE_DIR", storageRoot);
  close = await openTestDb();
});
beforeEach(() => signIn(null));
afterAll(async () => { await close?.(); await rm(storageRoot, { recursive: true, force: true }); });

const fulfilled = (results: PromiseSettledResult<unknown>[]) => results.filter(({ status }) => status === "fulfilled").length;
const total = async (table: typeof schema.publicVotes | typeof schema.attendance | typeof schema.payouts, eventId: string) =>
  (await testDb().select({ value: count() }).from(table).where(eq(table.eventId, eventId)))[0].value;

const gameForm = (extra: Record<string, string | File> = {}) => form({ title: "Kurgu Oyun", description: "Kısa bir bulmaca.", genre: "Bulmaca", engine: "Godot",
  instructions: "Ok tuşlarıyla oyna.", githubUrl: "https://github.com/example/game", ...extra });
async function openJam(eventId: string, revealAt = later(-5), deadline = later(60)) {
  await testDb().insert(schema.jamSettings).values({ eventId, theme: "Gizli Tema Pusula", revealAt, deadline, rules: "" });
}

it("01 aynı öğrenci aynı etkinliğe ikinci kez başvuramaz", async () => {
  const scene = await world();
  const { application } = await scene.applicant();
  await expect(scene.applicant({ studentId: application.studentId })).rejects.toThrow();
  const rows = await testDb().select().from(schema.applications).where(eq(schema.applications.studentId, application.studentId));
  expect(rows).toHaveLength(1);
});

it("02 iki organizatör son kontenjana aynı anda iki aday kabul edemez", async () => {
  const { decideApplication } = await import("../src/modules/admissions/review");
  const scene = await world({ capacity: 1 });
  const other = await person("İkinci Organizatör");
  await scene.grant(other.id, "organizer");
  const [first, second] = [await scene.applicant(), await scene.applicant()];
  const results = await Promise.allSettled([
    decideApplication(scene.organizer.id, scene.eventId, first.application.id, "accepted", "Kabul"),
    decideApplication(other.id, scene.eventId, second.application.id, "accepted", "Kabul"),
  ]);
  expect(fulfilled(results)).toBe(1);
  const accepted = await testDb().select().from(schema.applications)
    .where(and(eq(schema.applications.eventId, scene.eventId), eq(schema.applications.status, "accepted")));
  expect(accepted).toHaveLength(1);
  expect(await testDb().select().from(schema.invitations).where(eq(schema.invitations.eventId, scene.eventId))).toHaveLength(1);
});

it("03 önceki yıl reddedilen aday yeni başvurusunda tanınır", async () => {
  const { wasRejectedBefore } = await import("../src/modules/admissions/ranking");
  const [previous, current] = [await world({ year: 2025 }), await world({ year: 2026 })];
  const student = await current.student();
  await previous.applicant({ studentId: student.id, status: "rejected" });
  const returning = await current.applicant({ studentId: student.id });
  const fresh = await current.applicant();
  const rows = await testDb().select({ id: schema.applications.id, rejected: wasRejectedBefore(2026) }).from(schema.applications)
    .where(eq(schema.applications.eventId, current.eventId));
  expect(rows.find(({ id }) => id === returning.application.id)?.rejected).toBe(true);
  expect(rows.find(({ id }) => id === fresh.application.id)?.rejected).toBe(false);
});

it("04 e-posta gönderilemese de kabul kararı korunur ve ileti yeniden denenir", async () => {
  const { decideApplication } = await import("../src/modules/admissions/review");
  const { sendNext } = await import("../src/modules/delivery/outbox");
  const scene = await world();
  const { application } = await scene.applicant();
  await decideApplication(scene.organizer.id, scene.eventId, application.id, "accepted", "Kabul");
  const mail = () => testDb().select().from(schema.outboxMessages).where(eq(schema.outboxMessages.eventId, scene.eventId)).then(([row]) => row);
  // Diğer senaryoların iletileri sıraya karışmasın.
  await testDb().update(schema.outboxMessages).set({ availableAt: new Date(0) }).where(eq(schema.outboxMessages.eventId, scene.eventId));
  await sendNext({ close: () => undefined, send: async () => { throw new Error("SMTP kapalı"); } });
  const [saved] = await testDb().select().from(schema.applications).where(eq(schema.applications.id, application.id));
  expect(saved.status).toBe("accepted");
  expect((await mail()).state).toBe("pending");
  await testDb().update(schema.outboxMessages).set({ availableAt: new Date(0) }).where(eq(schema.outboxMessages.eventId, scene.eventId));
  const send = vi.fn(async () => "kabul-1");
  await sendNext({ close: () => undefined, send });
  expect(send).toHaveBeenCalledOnce();
  expect((await mail()).state).toBe("sent");
  const attempts = await testDb().select().from(schema.emailAttempts).where(eq(schema.emailAttempts.eventId, scene.eventId)).orderBy(schema.emailAttempts.attempt);
  expect(attempts.map(({ success }) => success)).toEqual([false, true]);
});

it("05 geçici giriş bilgisi ikinci kez kullanılamaz", async () => {
  const { issuePasswordToken, consumePasswordToken } = await import("../src/modules/identity/credentials");
  const user = await person();
  const token = await issuePasswordToken(testDb(), user.id, "activate", later(60));
  expect(await consumePasswordToken(testDb(), token, "activate", "Kurgu-parola-2026")).toBe(true);
  expect(await consumePasswordToken(testDb(), token, "activate", "Baska-parola-2026")).toBe(false);
  const expired = await issuePasswordToken(testDb(), user.id, "reset", later(1));
  await testDb().update(schema.authTokens).set({ expiresAt: new Date(Date.now() - 1), createdAt: later(-10) }).where(eq(schema.authTokens.purpose, "reset"));
  expect(await consumePasswordToken(testDb(), expired, "reset", "Baska-parola-2026")).toBe(false);
});

it("06 aday başka bir adayın transkriptini adresini bilse de açamaz", async () => {
  const { GET } = await import("../src/app/api/transkript/[id]/route");
  const scene = await world();
  const [owner, intruder] = [await scene.applicant(), await scene.applicant()];
  const open = async (userId: string | null) => {
    signIn(userId);
    return (await GET(new Request(`${origin}/api/transkript/${owner.application.id}`), { params: Promise.resolve({ id: owner.application.id }) })).status;
  };
  expect(await open(null)).toBe(401);
  expect(await open(intruder.user.id)).toBe(404);
  expect(await open((await world()).organizer.id)).toBe(404);
  // Yetkili istek yetki denetimini geçer. Testte S3 yoktur, bu yüzden 503 de kabul edilir.
  expect([303, 503]).toContain(await open(scene.organizer.id));
});

it("07 organizatör yetkili olmadığı etkinliği yönetemez", async () => {
  const { operate } = await import("../src/modules/operations/actions");
  const { decideApplication } = await import("../src/modules/admissions/review");
  const [mine, theirs] = [await world(), await world()];
  const { application } = await theirs.applicant();
  signIn(mine.organizer.id);
  expect(await operate("", form({ eventId: theirs.eventId, task: "budget", plannedMinor: "1000", currency: "TRY" }))).toMatch(/yetkin yok/);
  await expect(decideApplication(mine.organizer.id, theirs.eventId, application.id, "accepted", "Yetkisiz")).rejects.toThrow(/yetkin yok/);
  // Kendi etkinliğinin kimliğiyle başka etkinliğin kaydı da değiştirilemez.
  await expect(decideApplication(mine.organizer.id, mine.eventId, application.id, "accepted", "Yetkisiz")).rejects.toThrow();
  expect(await testDb().select().from(schema.budgets).where(eq(schema.budgets.eventId, theirs.eventId))).toHaveLength(0);
});

it("08–09 süresi dolan QR ve yinelenen yoklama reddedilir", async () => {
  const { attendanceUrl, checkIn, runOperation } = await import("../src/modules/operations/service");
  const scene = await world();
  const [first, second] = [await scene.applicant({ confirmed: true }), await scene.applicant({ confirmed: true })];
  const session = await scene.session(-10, 60);
  await runOperation(scene.organizer.id, scene.eventId, { task: "attendance-window", sessionId: session.id, minutes: 5 });
  const [window] = await testDb().select().from(schema.attendanceWindows).where(eq(schema.attendanceWindows.sessionId, session.id));
  const signature = attendanceUrl(window.id).searchParams.get("signature")!;
  await expect(checkIn(first.user.id, window.id, "0".repeat(64))).rejects.toThrow(/geçersiz/);
  const results = await Promise.allSettled(Array.from({ length: 4 }, () => checkIn(first.user.id, window.id, signature)));
  expect(fulfilled(results)).toBe(1);
  expect(await total(schema.attendance, scene.eventId)).toBe(1);
  await testDb().update(schema.attendanceWindows).set({ opensAt: later(-20), expiresAt: later(-10) }).where(eq(schema.attendanceWindows.id, window.id));
  await expect(checkIn(second.user.id, window.id, signature)).rejects.toThrow(/süresi/);
});

it("10 tasarımcı yetersizse tutarsız takım oluşmaz", async () => {
  const { generateTeams } = await import("../src/modules/operations/service");
  const scene = await world();
  for (let index = 0; index < 4; index++) await scene.applicant({ confirmed: true });
  await scene.applicant({ confirmed: true, category: scene.designer });
  const plan = [{ categoryId: scene.programmer.id, quantity: 2 }, { categoryId: scene.designer.id, quantity: 1 }];
  await expect(generateTeams(scene.organizer.id, scene.eventId, 2, plan)).rejects.toThrow(/yeterli/);
  expect(await testDb().select().from(schema.teams).where(eq(schema.teams.eventId, scene.eventId))).toHaveLength(0);
  expect(await testDb().select().from(schema.teamGenerations).where(eq(schema.teamGenerations.eventId, scene.eventId))).toHaveLength(0);
});

it("11 yarışma teması açıklanmadan önce hiçbir yanıtta yer almaz", async () => {
  const { loadEventPage } = await import("../src/modules/events/public");
  const scene = await world();
  await openJam(scene.eventId, later(30), later(90));
  expect(JSON.stringify(await loadEventPage(scene.event.slug))).not.toContain("Pusula");
  await testDb().update(schema.jamSettings).set({ revealAt: later(-1) }).where(eq(schema.jamSettings.eventId, scene.eventId));
  expect(JSON.stringify(await loadEventPage(scene.event.slug))).toContain("Pusula");
});

it("12 takımdan ayrılan üyenin yetkileri hemen kalkar", async () => {
  const { hasResourceAccess } = await import("../src/modules/identity/access");
  const { changeMembership } = await import("../src/modules/teams/service");
  const { submitGame } = await import("../src/modules/jam/submit");
  const scene = await world();
  const { user } = await scene.applicant({ confirmed: true });
  const team = await scene.team([user.id]);
  await openJam(scene.eventId);
  signIn(user.id);
  expect(await hasResourceAccess((await currentActor())!, "team", scene.eventId, team.id)).toBe(true);
  await changeMembership(scene.organizer.id, { eventId: scene.eventId, userId: user.id, teamId: "", reason: "Etkinlikten ayrıldı" });
  expect(await hasResourceAccess((await currentActor())!, "team", scene.eventId, team.id)).toBe(false);
  await expect(submitGame(user.id, team.id, gameForm())).rejects.toThrow(/etkin üyeliğin yok/);
  expect((await scene.audit()).some(({ action }) => action === "team.leave")).toBe(true);
});

it("13 süre dolduktan sonra teslim kabul edilmez", async () => {
  const { submitGame } = await import("../src/modules/jam/submit");
  const scene = await world();
  const { user } = await scene.applicant({ confirmed: true });
  const team = await scene.team([user.id]);
  await openJam(scene.eventId);
  expect((await submitGame(user.id, team.id, gameForm())).version).toBe(1);
  expect((await submitGame(user.id, team.id, gameForm())).version).toBe(2);
  await testDb().update(schema.jamSettings).set({ revealAt: later(-60), deadline: later(-1) }).where(eq(schema.jamSettings.eventId, scene.eventId));
  await expect(submitGame(user.id, team.id, gameForm())).rejects.toThrow(/süresi açık değil/);
  expect(await testDb().select().from(schema.submissions).where(eq(schema.submissions.eventId, scene.eventId))).toHaveLength(2);
});

async function juryScene() {
  const { juryAdmin } = await import("../src/modules/jam/jury");
  const scene = await world();
  const { user } = await scene.applicant({ confirmed: true });
  const entry = await scene.game((await scene.team([user.id])).id, user.id);
  const [first, second] = [await person("Jüri A"), await person("Jüri B")];
  await scene.grant(first.id, "juror");
  await scene.grant(second.id, "juror");
  signIn(scene.organizer.id);
  const rubric = (weights: number[]) => juryAdmin("", form({ operation: "rubric", eventId: scene.eventId, name: `Ödül ${weights.join("-")}`, resultsAt: later(60).toISOString(),
    criteria: JSON.stringify(weights.map((weight, index) => ({ label: `Kriter ${index}`, weight, min: 0, max: 10 }))) }));
  return { ...scene, entry, first, second, rubric, juryAdmin };
}

it("14 jüri üyesi başka jürinin puanını değiştiremez, kesinleşen puan kilitlenir", async () => {
  const { scoreGame } = await import("../src/modules/jam/jury");
  const scene = await juryScene();
  await scene.rubric([100]);
  const [rubric] = await testDb().select().from(schema.juryRubrics).where(eq(schema.juryRubrics.eventId, scene.eventId));
  const [criterion] = await testDb().select().from(schema.juryCriteria).where(eq(schema.juryCriteria.rubricId, rubric.id));
  await scene.juryAdmin("", form({ operation: "assignment", eventId: scene.eventId, email: scene.first.email, rubricId: rubric.id, selectionId: scene.entry.selection.id }));
  const [assignment] = await testDb().select().from(schema.juryAssignments).where(eq(schema.juryAssignments.eventId, scene.eventId));
  const score = (value: string, mode: string) => scoreGame("", form({ id: assignment.id, feedback: "", mode, [`score.${criterion.id}`]: value }));
  signIn(scene.first.id);
  expect(await score("11", "draft")).toMatch(/aralık dışında/);
  expect(await score("8", "draft")).toBe("Değerlendirme kaydedildi.");
  signIn(scene.second.id);
  expect(await score("1", "draft")).toBe("Atama sana ait değil.");
  signIn(scene.first.id);
  expect(await score("9", "final")).toBe("Değerlendirme kaydedildi.");
  expect(await score("2", "final")).toMatch(/değiştirilemez/);
  const [stored] = await testDb().select().from(schema.juryScores).where(eq(schema.juryScores.eventId, scene.eventId));
  expect(Number(stored.score)).toBe(9);
});

it("15 ağırlık toplamı 100 olmayan jüri ölçütü kaydedilmez", async () => {
  const scene = await juryScene();
  expect(await scene.rubric([60, 30])).toMatch(/toplamı 100/);
  expect(await testDb().select().from(schema.juryRubrics).where(eq(schema.juryRubrics.eventId, scene.eventId))).toHaveLength(0);
  expect(await scene.rubric([60, 40])).toBe("Jüri işlemi kaydedildi.");
});

async function payScene() {
  const { manageTraining } = await import("../src/modules/training/actions");
  const scene = await world();
  const instructor = await person("Kurgu Eğitmen");
  await scene.grant(instructor.id, "instructor");
  const session = await scene.session(-120, -30);
  const run = (values: Record<string, string>) => manageTraining("", form({ eventId: scene.eventId, ...values }));
  signIn(scene.organizer.id);
  expect(await run({ operation: "assign", sessionId: session.id, email: instructor.email, role: "instructor" })).toBe("Eğitim işlemi kaydedildi.");
  const [assignment] = await testDb().select().from(schema.trainingAssignments).where(eq(schema.trainingAssignments.eventId, scene.eventId));
  await run({ operation: "rate", assignmentId: assignment.id, rate: "600", currency: "TRY", effectiveAt: later(-1000).toISOString() });
  await run({ operation: "actual", sessionId: session.id, minutes: "90" });
  expect(await run({ operation: "approve", assignmentId: assignment.id, reason: "" })).toBe("Eğitim işlemi kaydedildi.");
  const payouts = () => testDb().select().from(schema.payouts).where(eq(schema.payouts.assignmentId, assignment.id)).orderBy(schema.payouts.version);
  return { ...scene, instructor, session, assignment, run, payouts };
}

it("16 onaylı hakediş sonraki tarife değişikliğinden etkilenmez", async () => {
  const scene = await payScene();
  await scene.run({ operation: "rate", assignmentId: scene.assignment.id, rate: "900", currency: "TRY", effectiveAt: later(-500).toISOString() });
  const [approved] = await scene.payouts();
  expect(approved).toMatchObject({ amountMinor: 90_000n, hourlyRateMinor: 60_000n, status: "approved" });
});

it("17 süre düzeltmesi yeni sürüm ve gerekçeli denetim kaydı üretir", async () => {
  const scene = await payScene();
  await scene.run({ operation: "actual", sessionId: scene.session.id, minutes: "60" });
  expect(await scene.run({ operation: "approve", assignmentId: scene.assignment.id, reason: "" })).toMatch(/gerekçe/);
  await scene.run({ operation: "approve", assignmentId: scene.assignment.id, reason: "Ders erken bitti" });
  expect((await scene.payouts()).map(({ version, amountMinor }) => [version, amountMinor])).toEqual([[1, 90_000n], [2, 60_000n]]);
  const trail = await scene.audit();
  expect(trail.find(({ action, reason }) => action === "training.actual-duration" && reason?.includes("90 → 60"))?.actorId).toBe(scene.organizer.id);
  expect(trail.find(({ action }) => action === "payout.correct")?.reason).toBe("Ders erken bitti");
});

it("18 eğitmen başka eğitmenin hakedişini okuyamaz", async () => {
  const { hasResourceAccess } = await import("../src/modules/identity/access");
  const scene = await payScene();
  const [payout] = await scene.payouts();
  const other = await person("Diğer Eğitmen");
  await scene.grant(other.id, "instructor");
  const can = async (userId: string) => { signIn(userId); return hasResourceAccess((await currentActor())!, "payout", scene.eventId, payout.id); };
  expect(await can(scene.instructor.id)).toBe(true);
  expect(await can(other.id)).toBe(false);
  expect(await can((await world()).organizer.id)).toBe(false);
});

it("19 yasak ve zararlı oyun dosyaları reddedilir, geride kayıt kalmaz", async () => {
  const { submitGame } = await import("../src/modules/jam/submit");
  const scene = await world();
  const { user } = await scene.applicant({ confirmed: true });
  const team = await scene.team([user.id]);
  await openJam(scene.eventId);
  const zip = (entries: Record<string, string>) => new File([Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([name, body]) => [name, strToU8(body)]))))], "oyun.zip", { type: "application/zip" });
  const send = (file: File) => submitGame(user.id, team.id, gameForm({ package: file }));
  await expect(send(new File(["MZ kurgu"], "oyun.zip", { type: "application/zip" }))).rejects.toThrow(/ZIP/);
  await expect(send(zip({ "index.html": "<p>", "kurulum.exe": "MZ" }))).rejects.toThrow(/izin verilmeyen/);
  await expect(send(zip({ "index.html": "<p>", "../kacis.js": "x" }))).rejects.toThrow(/yolu/);
  expect(await testDb().select().from(schema.submissions).where(eq(schema.submissions.eventId, scene.eventId))).toHaveLength(0);
  const saved = await send(zip({ "index.html": "<!doctype html><p>Kurgu oyun</p>" }));
  expect(saved.artifactId).toBeTruthy();
});

it("20 yeni etkinliğin teması eski etkinliği değiştirmez", async () => {
  const { copyEvent } = await import("../src/modules/events/service");
  const { loadEventPage } = await import("../src/modules/events/public");
  const scene = await world();
  const palette = { background: "#0B1020", surface: "#151D32", text: "#F1F5FF", accent: "#65F8BE", lightBackground: "#F4F6FC", lightText: "#172034" };
  const [theme] = await testDb().insert(schema.themeVersions).values({ eventId: scene.eventId, version: 1, label: "Kamp", palette, fontKey: "inter", homepageLayout: [], publishedAt: later(-5) }).returning();
  await testDb().insert(schema.eventThemePublications).values({ eventId: scene.eventId, themeVersionId: theme.id, publishedAt: later(-5) });
  const copy = await copyEvent(scene.organizer.id, scene.eventId, `${scene.event.slug}-2027`, 2027);
  await testDb().update(schema.themeVersions).set({ palette: { ...palette, accent: "#FFC66D" } }).where(eq(schema.themeVersions.eventId, copy));
  const page = await loadEventPage(scene.event.slug);
  expect(page && "theme" in page ? page.theme?.palette : null).toEqual(palette);
  expect(await loadEventPage(`${scene.event.slug}-2027`)).toBeNull();
});

it("21 GitHub kapalıyken teslim ve aday incelemesi çalışır", async () => {
  const { githubProfile } = await import("../src/modules/admissions/github");
  const { submitGame } = await import("../src/modules/jam/submit");
  const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Bağlantı yok"));
  try {
    expect(await githubProfile("https://github.com/example")).toBeNull();
    const scene = await world();
    const { user } = await scene.applicant({ confirmed: true });
    const team = await scene.team([user.id]);
    await openJam(scene.eventId);
    expect((await submitGame(user.id, team.id, gameForm())).githubUrl).toBe("https://github.com/example/game");
  } finally { fetch.mockRestore(); }
});

it("22 iptal edilen sertifika doğrulama sayfasında geçersiz görünür", async () => {
  const { issueCertificates } = await import("../src/modules/certificates/service");
  const { manageCertificate } = await import("../src/modules/certificates/actions");
  const { GET } = await import("../src/app/api/sertifika/[id]/route");
  const { default: VerificationPage } = await import("../src/app/sertifika/[code]/page");
  const scene = await world();
  const { user } = await scene.applicant({ confirmed: true });
  signIn(scene.organizer.id);
  await manageCertificate("", form({ operation: "template", eventId: scene.eventId, label: "Katılım", kind: "participant", attendance: "0" }));
  const [template] = await testDb().select().from(schema.certificateTemplates).where(eq(schema.certificateTemplates.eventId, scene.eventId));
  expect(await issueCertificates(scene.organizer.id, scene.eventId, template.id)).toBe(1);
  await expect(issueCertificates(scene.organizer.id, scene.eventId, template.id)).rejects.toThrow(/zaten var/);
  const [certificate] = await testDb().select().from(schema.certificates).where(eq(schema.certificates.eventId, scene.eventId));
  const page = async () => JSON.stringify(await VerificationPage({ params: Promise.resolve({ code: certificate.verificationCode }) }));
  const download = async () => (await GET(new Request(origin), { params: Promise.resolve({ id: certificate.id }) })).status;
  expect(await page()).toContain("Belge geçerli.");
  expect(await download()).toBe(404); // Organizatör başkasının belgesini indiremez.
  signIn(user.id);
  expect(await download()).toBe(200);
  signIn(scene.organizer.id);
  await manageCertificate("", form({ operation: "revoke", eventId: scene.eventId, certificateId: certificate.id, reason: "Yanlış kişi" }));
  expect(await page()).toContain("iptal edilmiş");
  signIn(user.id);
  expect(await download()).toBe(404);
});

it("23 HTML5 oyun ana uygulamadan yalıtılır", async () => {
  const { GET } = await import("../src/app/oyun-dosyasi/[submission]/[key]/[...path]/route");
  const { submitGame } = await import("../src/modules/jam/submit");
  const { playUrl, validPlayKey } = await import("../src/modules/jam/play");
  const scene = await world();
  const { user } = await scene.applicant({ confirmed: true });
  const team = await scene.team([user.id]);
  await openJam(scene.eventId);
  const archive = new File([Buffer.from(zipSync({ "index.html": strToU8("<!doctype html><script src=oyun.js></script>"), "oyun.js": strToU8("1") }))], "oyun.zip", { type: "application/zip" });
  const submission = await submitGame(user.id, team.id, gameForm({ package: archive }));
  const [, , id, key] = playUrl(submission.id).split("/");
  const open = (value: string, path = "index.html") => GET(new Request(origin), { params: Promise.resolve({ submission: id, key: value, path: path.split("/") }) });
  const response = await open(key);
  expect(response.status).toBe(200);
  const policy = response.headers.get("content-security-policy")!;
  expect(policy).toMatch(/sandbox/);
  expect(policy).not.toMatch(/allow-same-origin/);
  expect(response.headers.get("set-cookie")).toBeNull();
  expect((await open(`${key.slice(0, -2)}xx`)).status).toBe(404);
  expect((await open(key, "../.env")).status).toBe(404);
  expect(validPlayKey(submission.id, key, Date.now() + 6 * 3_600_000)).toBe(false);
});

it("24 eş zamanlı oylar kategori başına bir kez sayılır", async () => {
  const { vote } = await import("../src/modules/jam/actions");
  const scene = await world();
  const { user } = await scene.applicant({ confirmed: true });
  const entry = await scene.game((await scene.team([user.id])).id, user.id, true);
  const [award] = await testDb().insert(schema.awardCategories).values({ eventId: scene.eventId, name: "Halk ödülü", kind: "public_vote", tieBreakRule: "shared_rank",
    publicVoteStartsAt: later(-5), publicVoteEndsAt: later(30), resultsAt: later(60) }).returning();
  const cast = () => vote("", form({ awardId: award.id, gameId: entry.game.id }));
  signIn((await person()).id);
  const answers = await Promise.all(Array.from({ length: 6 }, cast));
  expect(answers.filter((text) => text === "Oyun kaydedildi.")).toHaveLength(1);
  expect(await total(schema.publicVotes, scene.eventId)).toBe(1);
  signIn((await person()).id);
  expect(await cast()).toBe("Oyun kaydedildi.");
  await testDb().update(schema.awardCategories).set({ publicVoteEndsAt: later(-1) }).where(eq(schema.awardCategories.id, award.id));
  signIn((await person()).id);
  expect(await cast()).toMatch(/açık değil/);
  expect(await total(schema.publicVotes, scene.eventId)).toBe(2);
  expect(await testDb().select().from(schema.publicVotes).where(and(eq(schema.publicVotes.eventId, scene.eventId), isNull(schema.publicVotes.gameId)))).toHaveLength(0);
});

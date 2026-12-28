import { and, eq, sql } from "drizzle-orm";
import { jamRules, jamTitle, jamVenue, third } from "../modules/events/editions";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

const demoEventRoles = ["organizer", "instructor", "assistant", "juror", "participant", "applicant"] as const;
const demoRoles = ["administrator", ...demoEventRoles] as const;
const demoEvents = [
  { slug: "demo-basvuru", title: jamTitle, status: "published", offset: 0, accent: "#65F8BE" },
  { slug: "demo-egitim", title: "Oyun geliştirme atölyesi", status: "published", offset: -14, accent: "#BCA4FF" },
  { slug: "demo-arsiv", title: "Platform oyunları", status: "archived", offset: -380, accent: "#FFC66D" },
] as const;

function demoId(sequence: number) {
  return `c0de0000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
}

function afterDays(now: Date, days: number) {
  return new Date(now.getTime() + days * 86_400_000);
}

export async function seedDemo<TResult extends PgQueryResultHKT>(
  db: PgDatabase<TResult>,
  now = new Date(),
) {
  await db.transaction(async (tx) => {
    await tx.insert(schema.users).values(demoRoles.map((role, index) => ({
      id: demoId(index + 1),
      name: `Demo ${role}`,
      email: `${role}@gamejam.example.test`,
      emailVerified: true,
    }))).onConflictDoNothing({ target: schema.users.id });
    await tx.insert(schema.systemRoles).values({
      userId: demoId(1), role: "administrator",
    }).onConflictDoNothing();

    for (const [index, event] of demoEvents.entries()) {
      const eventId = demoId(100 + index);
      const themeVersionId = demoId(200 + index);
      const ruleVersionId = demoId(300 + index);
      const formVersionId = demoId(400 + index);
      const programmerId = demoId(500 + index);
      const designerId = demoId(600 + index);
      const phaseStart = afterDays(now, event.offset - 1);
      // The archive must stay older than the 2026 event, or earlier rejections would not count.
      const year = event.slug === "demo-basvuru" ? 2026
        : event.status === "archived" ? Math.min(phaseStart.getUTCFullYear(), 2025) : phaseStart.getUTCFullYear();
      // The workshop stays in its training stage for as long as a free demo database lives.
      const trainingEnd = event.slug === "demo-egitim" ? 50 : 19;
      const palette = {
        background: "#0B1020", surface: "#151D32", text: "#F1F5FF", accent: event.accent,
        lightBackground: "#F4F6FC", lightText: "#172034",
      };
      const history = event.slug === "demo-basvuru";
      const description = history ? third.summary : event.status === "archived"
        ? "Kayıp Sinyal ve Kristal Hafıza platformu denemek için hazırlandı. Yarışmaya teslim edilen oyunlar arşivdeki yıl sayfalarında yer alıyor."
        : "Bu atölyede eğitim takvimini, ders materyallerini ve yoklama akışını deneyebilirsin.";
      const info = {
        title: event.title, description, location: history ? jamVenue : "Çevrim içi",
        rules: history ? jamRules.join("\n") : "Yalnızca kurgu veriler kullan. Erişim etkinlikteki rolüne göre belirlenir.",
      };
      await tx.insert(schema.events).values({
        id: eventId, slug: event.slug, ...info, year,
        contactEmail: "info@gamejam.example.test",
        timezone: "Europe/Istanbul", status: event.status,
      }).onConflictDoNothing({ target: schema.events.id });
      await tx.update(schema.events).set(info).where(and(eq(schema.events.id, eventId),
        eq(schema.events.description, "Tamamen sentetik etkinlik verisi."), eq(schema.events.rules, "Demo etkinlik kuralları")));
      if (!history) {
        const oldName = event.status === "archived" ? "Deneme oyunları" : "Oyun geliştirme atölyesi · Eğitim denemesi";
        await tx.update(schema.events).set({ title: info.title, location: info.location })
          .where(and(eq(schema.events.id, eventId), eq(schema.events.title, oldName)));
      }
      await tx.insert(schema.eventRoles).values(demoEventRoles.map((role, roleIndex) => ({
        eventId, userId: demoId(roleIndex + 2), role,
      }))).onConflictDoNothing();
      await tx.insert(schema.eventPhases).values([
        { eventId, kind: "application", startsAt: phaseStart, endsAt: afterDays(phaseStart, 8), visible: true },
        { eventId, kind: "training", startsAt: afterDays(phaseStart, 10), endsAt: afterDays(phaseStart, trainingEnd), visible: true },
        { eventId, kind: "jam", startsAt: afterDays(phaseStart, trainingEnd), endsAt: afterDays(phaseStart, trainingEnd + 3), visible: true },
        { eventId, kind: "results", startsAt: afterDays(phaseStart, trainingEnd + 4), endsAt: afterDays(phaseStart, trainingEnd + 8), visible: true },
      ]).onConflictDoNothing();
      await tx.insert(schema.eventCategories).values([
        { id: programmerId, eventId, code: "programmer", label: "Programcı", capacity: 16 },
        { id: designerId, eventId, code: "designer", label: "Tasarımcı", capacity: 8 },
      ]).onConflictDoNothing({ target: schema.eventCategories.id });
      await tx.insert(schema.eventRuleVersions).values({
        id: ruleVersionId, eventId, version: 1, attendanceThreshold: "80", inviteHours: 48, publishedAt: phaseStart,
      }).onConflictDoNothing({ target: schema.eventRuleVersions.id });
      await tx.insert(schema.themeVersions).values({
        id: themeVersionId, eventId, version: 1, label: "Kamp", palette, fontKey: "space-grotesk",
        homepageLayout: ["hero", "training", "instructors", "jury", "sponsors", "faq", "application"],
        publishedAt: phaseStart,
      }).onConflictDoNothing({ target: schema.themeVersions.id });
      await tx.insert(schema.eventThemePublications).values({
        eventId, themeVersionId, publishedAt: phaseStart,
      }).onConflictDoNothing();
      await tx.insert(schema.formVersions).values({
        id: formVersionId, eventId, version: 1, publishedAt: phaseStart,
      }).onConflictDoNothing({ target: schema.formVersions.id });
      const fields = [
        ["full_name", "Ad soyad", "text", true], ["student_number", "Öğrenci numarası", "text", true],
        ["phone", "Telefon", "phone", true], ["email", "Üniversite e-postası", "email", true],
        ["faculty", "Fakülte / yüksekokul", "choice", true], ["department", "Bölüm", "choice", true],
        ["class_year", "Sınıf", "integer", true], ["gpa", "Genel not ortalaması", "decimal", true],
        ["category", "Kategori", "choice", true], ["transcript", "Transkript", "file", true],
        ["github", "GitHub", "url", false], ["portfolio", "Portfolyo", "url", false],
        ["experience", "Önceki deneyim", "long_text", false], ["tools", "Teknoloji ve araçlar", "long_text", false],
        ["motivation", "Motivasyon", "long_text", false],
      ] as const;
      await tx.insert(schema.formFields).values(fields.map(([key, label, fieldType, required], position) => ({
        eventId, formVersionId, key, label, fieldType, required, position,
      }))).onConflictDoNothing();
      const creativeFields = [
        { label: "Kavram 1", kind: "concept" }, { label: "Kavram 2", kind: "concept" },
        { label: "Renk 1", kind: "color" }, { label: "Renk 2", kind: "color" },
        { label: "Cümle", kind: "sentence" },
      ] as const;
      await tx.insert(schema.creativeFields).values(creativeFields.map(({ label, kind }, position) => ({
        label, kind,
        eventId, ruleVersionId, position, required: true, deadline: afterDays(phaseStart, trainingEnd - 1),
      }))).onConflictDoNothing();
      const teamRuleId = demoId(700 + index);
      await tx.insert(schema.teamRules).values({
        id: teamRuleId, eventId, ruleVersionId, teamCount: 8, teamSize: 3,
      }).onConflictDoNothing({ target: schema.teamRules.id });
      await tx.insert(schema.teamCategoryRules).values([
        { eventId, teamRuleId, categoryId: programmerId, perTeam: 2 },
        { eventId, teamRuleId, categoryId: designerId, perTeam: 1 },
      ]).onConflictDoNothing();
      const selectionRuleVersionId = demoId(900 + index);
      await tx.insert(schema.selectionRuleVersions).values({
        id: selectionRuleVersionId, eventId, version: 1, classPriorityYears: [2, 3],
        previousRejectionPriority: true, classBonus: 5, rejectionBonus: 3, publishedAt: phaseStart,
      }).onConflictDoNothing({ target: schema.selectionRuleVersions.id });
      await tx.insert(schema.storageQuotas).values({ eventId, maxBytes: 536870912n, usedBytes: 0n }).onConflictDoNothing();
      const criteria = [["Motivasyon", "40"], ["Deneyim ve portfolyo", "35"], ["Teknik hazırlık", "25"]] as const;
      await tx.insert(schema.selectionCriteria).values(criteria.map(([label, weight], position) => ({
        id: demoId(2000 + index * 10 + position), eventId, ruleVersionId: selectionRuleVersionId,
        label, weight, minScore: "0", maxScore: "10",
      }))).onConflictDoNothing();
      const competition = {
        theme: history ? "Zaman" : "Kaybolan Sinyal",
        rules: history ? jamRules.slice(2).join("\n") : "Ekibinle temaya uygun bir oyun geliştir. Süre dolmadan oynanış talimatlarını ve oyun bağlantısını teslim et.",
      };
      await tx.update(schema.jamSettings).set(competition).where(and(eq(schema.jamSettings.eventId, eventId),
        eq(schema.jamSettings.rules, "Demo yarışma kuralları")));
      await tx.insert(schema.jamSettings).values({
        eventId, ...competition,
        revealAt: afterDays(phaseStart, trainingEnd), deadline: afterDays(phaseStart, trainingEnd + 3),
      }).onConflictDoNothing();
      if (event.status === "archived") {
        const generationId = demoId(1000);
        const teamId = demoId(1001);
        const gameId = demoId(1002);
        const submissionId = demoId(1003);
        const demoGame = { slug: "kayip-sinyal", title: "Kayıp Sinyal", genre: "Bulmaca" };
        await tx.insert(schema.teamGenerations).values({
          id: generationId, eventId, teamRuleId, actorId: demoId(2), state: "published", randomSeed: "demo-archive",
        }).onConflictDoNothing();
        await tx.insert(schema.teams).values({
          id: teamId, eventId, generationId, slug: "demo-sinyal", name: "Demo Sinyal Ekibi",
        }).onConflictDoNothing();
        await tx.insert(schema.games).values({ id: gameId, eventId, teamId, slug: demoGame.slug, title: demoGame.title })
          .onConflictDoNothing();
        await tx.insert(schema.submissions).values({
          id: submissionId, eventId, gameId, authorId: demoId(6), version: 1,
          title: demoGame.title, genre: demoGame.genre, engine: "Canvas 2D",
          description: "Sentetik Game Jam etkinliği için hazırlanmış oynanabilir bir demo. Mor engellerin arasından geç ve kayıp sinyalleri bul.",
          instructions: "Başlat düğmesine bas. Ok tuşlarıyla veya ekran düğmeleriyle hareket et. Sekiz sinyali topla ve engellerden kaçın.",
        }).onConflictDoNothing();
        await tx.insert(schema.submissionMembers).values({
          eventId, submissionId, userId: demoId(6), publicName: "Demo Sinyal Ekibi", contribution: "Oyun geliştirme",
        }).onConflictDoNothing();
        await tx.insert(schema.gamePublications).values({
          gameId, submissionId, eventId, approvedBy: demoId(2), publishedAt: afterDays(phaseStart, 27),
          gameEntryPath: "/kayip-sinyal/index.html",
        }).onConflictDoNothing();
        const memoryGame = { slug: "kristal-hafiza", title: "Kristal Hafıza", genre: "Hafıza" };
        const memoryGameId = demoId(1004);
        const memorySubmissionId = demoId(1005);
        await tx.insert(schema.games).values({ id: memoryGameId, eventId, teamId, slug: memoryGame.slug, title: memoryGame.title })
          .onConflictDoNothing();
        await tx.insert(schema.submissions).values({
          id: memorySubmissionId, eventId, gameId: memoryGameId, authorId: demoId(6), version: 1,
          title: memoryGame.title, genre: memoryGame.genre, engine: "HTML5",
          description: "Kapalı kristalleri aç ve aynı işareti taşıyan çiftleri bul.",
          instructions: "Bir kristali seç, ardından aynı işareti taşıyan kristali bul. Sekiz çifti tamamla.",
        }).onConflictDoNothing();
        await tx.insert(schema.submissionMembers).values({
          eventId, submissionId: memorySubmissionId, userId: demoId(6), publicName: "Demo Sinyal Ekibi", contribution: "Oyun geliştirme",
        }).onConflictDoNothing();
        await tx.insert(schema.gamePublications).values({
          gameId: memoryGameId, submissionId: memorySubmissionId, eventId, approvedBy: demoId(2),
          publishedAt: afterDays(phaseStart, 27), gameEntryPath: "/kristal-hafiza/index.html",
        }).onConflictDoNothing();
        await tx.update(schema.archivePublications).set({
          snapshot: sql`${schema.archivePublications.snapshot} || ${JSON.stringify(info)}::jsonb`,
        }).where(and(eq(schema.archivePublications.eventId, eventId),
          sql`${schema.archivePublications.snapshot}->>'title' in ('Demo · Arşivlenen Game Jam', 'Deneme oyunları')`));
        await tx.insert(schema.archivePublications).values({
          eventId, themeVersionId, publishedBy: demoId(2),
          snapshot: {
            ...info, year, jamTheme: "Kaybolan Sinyal",
            games: [demoGame, memoryGame], awards: [],
            people: [{ name: "Demo organizer", role: "Organizatör" }, { name: "Demo instructor", role: "Eğitmen" }, { name: "Demo jury", role: "Jüri" }],
            teams: [{ name: "Demo Sinyal Ekibi", members: 1 }],
          },
          publishedAt: afterDays(phaseStart, 27),
        }).onConflictDoNothing();
      }
    }

    await tx.insert(schema.studentEmailDomains).values({
      domain: "students.gamejam.example.test",
    }).onConflictDoNothing();
  });
}

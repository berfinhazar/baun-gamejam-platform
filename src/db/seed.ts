import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

const demoEventRoles = ["organizer", "instructor", "assistant", "juror", "participant", "applicant"] as const;
const demoRoles = ["administrator", ...demoEventRoles] as const;
const demoEvents = [
  { slug: "demo-basvuru", title: "Demo · Başvurusu Açık Kamp", status: "published", offset: 0, accent: "#65F8BE" },
  { slug: "demo-egitim", title: "Demo · Eğitim Kampı", status: "published", offset: -14, accent: "#BCA4FF" },
  { slug: "demo-arsiv", title: "Demo · Arşivlenen Game Jam", status: "archived", offset: -380, accent: "#FFC66D" },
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
      const palette = {
        background: "#0B1020", surface: "#151D32", text: "#F1F5FF", accent: event.accent,
        lightBackground: "#F4F6FC", lightText: "#172034",
      };
      await tx.insert(schema.events).values({
        id: eventId, slug: event.slug, title: event.title, year: phaseStart.getUTCFullYear(),
        description: "Tamamen sentetik etkinlik verisi.", location: "Demo Kampüs",
        contactEmail: "info@gamejam.example.test", rules: "Demo etkinlik kuralları",
        timezone: "Europe/Istanbul", status: event.status,
      }).onConflictDoNothing({ target: schema.events.id });
      await tx.insert(schema.eventRoles).values(demoEventRoles.map((role, roleIndex) => ({
        eventId, userId: demoId(roleIndex + 2), role,
      }))).onConflictDoNothing();
      await tx.insert(schema.eventPhases).values([
        { eventId, kind: "application", startsAt: phaseStart, endsAt: afterDays(phaseStart, 8), visible: true },
        { eventId, kind: "training", startsAt: afterDays(phaseStart, 10), endsAt: afterDays(phaseStart, 19), visible: true },
        { eventId, kind: "jam", startsAt: afterDays(phaseStart, 19), endsAt: afterDays(phaseStart, 22), visible: true },
        { eventId, kind: "results", startsAt: afterDays(phaseStart, 23), endsAt: afterDays(phaseStart, 27), visible: true },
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
        eventId, ruleVersionId, position, required: true, deadline: afterDays(phaseStart, 18),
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
        previousRejectionPriority: true, publishedAt: phaseStart,
      }).onConflictDoNothing({ target: schema.selectionRuleVersions.id });
      await tx.insert(schema.jamSettings).values({
        eventId, theme: "Kaybolan Sinyal", rules: "Demo yarışma kuralları",
        revealAt: afterDays(phaseStart, 19), deadline: afterDays(phaseStart, 22),
      }).onConflictDoNothing();
      if (event.status === "archived") {
        await tx.insert(schema.archivePublications).values({
          eventId, themeVersionId, publishedBy: demoId(2),
          snapshot: {
            title: event.title, year: phaseStart.getUTCFullYear(), jamTheme: "Kaybolan Sinyal",
            games: [], awards: [],
          },
          publishedAt: afterDays(phaseStart, 27),
        }).onConflictDoNothing();
      }
    }

    await tx.insert(schema.studentEmailDomains).values({
      domain: "students.gamejam.example.test",
    }).onConflictDoNothing();
    const facultyId = demoId(800);
    await tx.insert(schema.faculties).values({
      id: facultyId, code: "demo-muh", name: "Demo Mühendislik Fakültesi",
    }).onConflictDoNothing({ target: schema.faculties.id });
    await tx.insert(schema.departments).values({
      facultyId, code: "demo-bm", name: "Demo Bilgisayar Mühendisliği",
    }).onConflictDoNothing();
  });
}

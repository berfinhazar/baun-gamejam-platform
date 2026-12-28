import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { demoTranscript } from "../modules/admissions/demo-transcript";
import { seal, studentHash } from "../modules/delivery/secrets";
import { academicRecord, demoPrograms } from "./demo-curricula";
import { demoDesigners, demoProgrammers } from "./demo-people";
import * as schema from "./schema";

/**
 * Seventy invented people for sixteen programmer and eight designer places.
 * Addresses use the reserved .test domain. A double hyphen cannot be registered on GitHub,
 * so no real account is ever read or scored for an invented applicant.
 */
export const demoApplicantCount = demoProgrammers.length + demoDesigners.length;

function demoId(sequence: number) {
  return `c0de0000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
}

function slug(name: string) {
  return name.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFKD").replace(/\p{M}/gu, "").replace(/ /g, "-");
}

export function demoApplicants() {
  return [...demoProgrammers, ...demoDesigners].map((person, index) => {
    const program = demoPrograms[person.program];
    const record = academicRecord(program, person.classYear, person.level, 7001 + index * 131);
    const name = `${person.first} ${person.last}`;
    // Admission year, an invented unit number and an order number that skips around like real registrations.
    const studentNumber = `${record.admissionYear}${program.unit}${String(1 + index * 53 % 211).padStart(3, "0")}`;
    return {
      name, program: program.department, category: index < demoProgrammers.length ? "programmer" : "designer",
      email: `${slug(name).replace(/-/g, ".")}@ogrenci.gamejam.example.test`, studentNumber,
      phone: `0500 000 ${String(10 + index * 37 % 90)} ${String(10 + index * 23 % 90)}`,
      classYear: person.classYear, gpa: record.gpa,
      answers: { experience: person.experience, tools: person.tools, motivation: person.motivation },
      github: person.github ? `https://github.com/demo--${slug(name)}` : null,
      portfolio: person.portfolio ? `https://portfolyo.example.test/${slug(name)}` : null,
      rejectedLastYear: person.rejectedLastYear ?? false,
      transcript: { first: person.first, last: person.last, studentNumber, classYear: person.classYear, program, record },
    };
  });
}

/** Rebuilds the sample document behind a storage key, for this year's or last year's application. */
export async function demoTranscriptFile(sequence: number) {
  const person = demoApplicants()[(sequence - 10_001) % 20_000];
  return person ? demoTranscript(person.transcript) : null;
}

/** Adds the applicants once. Later starts leave them alone, so the instructor's decisions survive. */
export async function seedDemoApplicants<TResult extends PgQueryResultHKT>(db: PgDatabase<TResult>, now = new Date()) {
  const people = demoApplicants();
  const [seeded] = await db.select({ id: schema.applications.id }).from(schema.applications).where(eq(schema.applications.id, demoId(10_001)));
  if (seeded) return 0;
  const documents: Buffer[] = [];
  for (const person of people) documents.push(await demoTranscript(person.transcript));
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(schema.events).where(eq(schema.events.slug, "demo-basvuru")).for("update");
    const [archive] = await tx.select().from(schema.events).where(eq(schema.events.slug, "demo-arsiv"));
    if (!current || !archive || current.selectionFinalizedAt) return 0;
    const [existing] = await tx.select({ id: schema.applications.id }).from(schema.applications)
      .where(eq(schema.applications.id, demoId(10_001)));
    if (existing) return 0;

    const eventIds = [current.id, archive.id];
    const forms = await tx.select().from(schema.formVersions)
      .where(and(inArray(schema.formVersions.eventId, eventIds), eq(schema.formVersions.version, 1)));
    const categories = await tx.select().from(schema.eventCategories).where(inArray(schema.eventCategories.eventId, eventIds));
    const fields = await tx.select().from(schema.formFields).where(eq(schema.formFields.eventId, current.id));
    const programs = await tx.select().from(schema.departments)
      .where(inArray(schema.departments.code, people.map(person => person.program)));
    const [phase] = await tx.select().from(schema.eventPhases)
      .where(and(eq(schema.eventPhases.eventId, current.id), eq(schema.eventPhases.kind, "application")));
    const form = (eventId: string) => forms.find(row => row.eventId === eventId)!;
    const opened = Math.min(phase.startsAt.getTime(), now.getTime() - 3_600_000);

    for (const [index, person] of people.entries()) {
      const program = programs.find(row => row.code === person.program);
      if (!program) throw new Error("Bölüm kaydı eksik: " + person.program);
      const [student] = await tx.insert(schema.studentIdentities).values({
        studentNumberHash: studentHash(person.studentNumber), studentNumberCiphertext: seal(person.studentNumber, "student_number"),
      }).returning({ id: schema.studentIdentities.id });
      const bytes = documents[index];

      const apply = async (event: typeof current, sequence: number, submittedAt: Date, rejected: boolean) => {
        const [file] = await tx.insert(schema.files).values({
          id: demoId(sequence + 10_000), eventId: event.id, bytes: BigInt(bytes.length), storageKey: `demo-transcripts/aday/${sequence}.pdf`,
          originalName: "transkript.pdf", mimeType: "application/pdf", sha256: createHash("sha256").update(bytes).digest("hex"),
          access: "private", scanState: "clean", uploadedAt: submittedAt,
        }).returning({ id: schema.files.id });
        const [application] = await tx.insert(schema.applications).values({
          id: demoId(sequence), eventId: event.id, formVersionId: form(event.id).id,
          categoryId: categories.find(row => row.eventId === event.id && row.code === person.category)!.id,
          studentId: student.id, email: person.email, fullName: person.name, phone: person.phone, departmentId: program.id,
          classYear: rejected ? Math.max(1, person.classYear - 1) : person.classYear, gpa: person.gpa, extractedGpa: person.gpa,
          transcriptId: file.id, emailVerifiedAt: submittedAt, submittedAt, updatedAt: submittedAt,
          status: rejected ? "rejected" : "under_review",
        }).returning({ id: schema.applications.id });
        return { application, file };
      };

      const submittedAt = new Date(opened + (now.getTime() - opened) * (index + 1) / (people.length + 1));
      const { application, file } = await apply(current, 10_001 + index, submittedAt, false);
      if (person.rejectedLastYear) {
        await apply(archive, 30_001 + index, new Date(now.getTime() - 380 * 86_400_000), true);
      }
      await tx.insert(schema.studentVerifications).values({
        eventId: current.id, applicationId: application.id, reviewerId: demoId(1), evidenceId: file.id,
        status: "verified", reason: "Kurgu belge, örnek veriyle birlikte doğrulandı.", reviewedAt: submittedAt,
      });
      const values = { ...person.answers, github: person.github, portfolio: person.portfolio };
      const answers = Object.entries(values).flatMap(([key, value]) => {
        const field = fields.find(row => row.formVersionId === form(current.id).id && row.key === key);
        return value && field ? [{ eventId: current.id, applicationId: application.id, fieldId: field.id, value }] : [];
      });
      if (answers.length) await tx.insert(schema.applicationAnswers).values(answers);
    }
    return people.length;
  });
}

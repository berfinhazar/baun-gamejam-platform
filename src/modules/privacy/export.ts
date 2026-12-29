import { asc, eq } from "drizzle-orm";
import { getDb } from "../../db/client";
import {
  applicationAnswers, applications, attendance, certificates, creativeFields, creativeInputs, departments, eventRoles, events, faculties, formFields,
  mediaComments, notifications, submissions, submissionMembers, teamMembers, teams, trainingQuestions, trainingSessions, users,
} from "../../db/schema";

/**
 * Kişinin kendi verisi. Komisyonun notları, puanlar ve başka kişilere ait bilgiler bilerek dışarıda kalır.
 * Her sorgu oturumdaki kullanıcı kimliğiyle sınırlıdır.
 */
export async function personalExport(userId: string) {
  const db = getDb();
  const [[profile], roles, applied, answers, attended, ideas, membership, games, questions, documents, comments, messages] = await Promise.all([
    db.select({ ad: users.name, eposta: users.email }).from(users).where(eq(users.id, userId)),
    db.select({ etkinlik: events.title, rol: eventRoles.role, kaldirilma: eventRoles.revokedAt }).from(eventRoles).innerJoin(events, eq(events.id, eventRoles.eventId)).where(eq(eventRoles.userId, userId)),
    db.select({ etkinlik: events.title, ad: applications.fullName, eposta: applications.email, telefon: applications.phone, fakulte: faculties.name, bolum: departments.name, sinif: applications.classYear, durum: applications.status, yapayZekaIzni: applications.aiConsentAt })
      .from(applications).innerJoin(events, eq(events.id, applications.eventId)).innerJoin(departments, eq(departments.id, applications.departmentId))
      .innerJoin(faculties, eq(faculties.id, departments.facultyId)).where(eq(applications.userId, userId)),
    db.select({ etkinlik: events.title, soru: formFields.label, yanit: applicationAnswers.value }).from(applicationAnswers).innerJoin(applications, eq(applications.id, applicationAnswers.applicationId))
      .innerJoin(formFields, eq(formFields.id, applicationAnswers.fieldId)).innerJoin(events, eq(events.id, applications.eventId)).where(eq(applications.userId, userId)),
    db.select({ egitim: trainingSessions.title, durum: attendance.status, zaman: attendance.recordedAt }).from(attendance).innerJoin(trainingSessions, eq(trainingSessions.id, attendance.sessionId)).where(eq(attendance.userId, userId)),
    db.select({ alan: creativeFields.label, deger: creativeInputs.value }).from(creativeInputs).innerJoin(creativeFields, eq(creativeFields.id, creativeInputs.fieldId)).where(eq(creativeInputs.userId, userId)),
    db.select({ takim: teams.name, katilma: teamMembers.joinedAt, ayrilma: teamMembers.leftAt }).from(teamMembers).innerJoin(teams, eq(teams.id, teamMembers.teamId)).where(eq(teamMembers.userId, userId)),
    db.select({ oyun: submissions.title, surum: submissions.version, gorev: submissionMembers.contribution, zaman: submissions.submittedAt }).from(submissionMembers)
      .innerJoin(submissions, eq(submissions.id, submissionMembers.submissionId)).where(eq(submissionMembers.userId, userId)),
    db.select({ soru: trainingQuestions.body, zaman: trainingQuestions.createdAt }).from(trainingQuestions).where(eq(trainingQuestions.authorId, userId)),
    db.select({ ad: certificates.displayName, kod: certificates.verificationCode, verilme: certificates.issuedAt, iptal: certificates.revokedAt }).from(certificates).where(eq(certificates.userId, userId)),
    db.select({ yorum: mediaComments.body, zaman: mediaComments.createdAt }).from(mediaComments).where(eq(mediaComments.userId, userId)),
    db.select({ bildirim: notifications.body, zaman: notifications.visibleAt }).from(notifications).where(eq(notifications.userId, userId)).orderBy(asc(notifications.visibleAt)),
  ]);
  return { olusturma: new Date().toISOString(), hesap: profile, roller: roles, basvurular: applied, basvuruYanitlari: answers, yoklama: attended, yaraticiGirdiler: ideas,
    takimlar: membership, oyunTeslimleri: games, egitimSorulari: questions, belgeler: documents, yorumlar: comments, bildirimler: messages };
}

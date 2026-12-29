import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { applicantDocument } from "../modules/admissions/demo-document";
import { seal, studentHash } from "../modules/delivery/secrets";
import { calculatePayout } from "../modules/training/rules";
import * as schema from "./schema";

const id = (sequence: number) => `c0de0000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
const eventId = id(101);
const [organizer, instructor, assistant, juror, participant] = [2, 3, 4, 5, 6].map(id);
const minute = 60_000;
const day = 1440 * minute;

const mates = [
  { name: "Deniz Arslan", category: "programmer" }, { name: "Ece Polat", category: "designer" },
  { name: "Bora Yalçın", category: "programmer" }, { name: "Lale Erdem", category: "programmer" }, { name: "Ayaz Korkmaz", category: "designer" },
];

/**
 * Atölye etkinliğini çalışan bir örneğe dönüştürür: takımlar, açık yarışma, jüri ataması, hakediş, bütçe ve duyurular.
 * Bütün kişiler ve tutarlar kurgudur. Takım varsa hiçbir şey yazmaz, demo sırasında yapılan değişiklikler korunur.
 */
export async function seedDemoShowcase<Result extends PgQueryResultHKT>(db: PgDatabase<Result>, now = new Date()) {
  return db.transaction(async (tx) => {
    const [event] = await tx.select().from(schema.events).where(eq(schema.events.id, eventId)).for("update");
    const [existing] = await tx.select({ id: schema.teamGenerations.id }).from(schema.teamGenerations).where(eq(schema.teamGenerations.eventId, eventId)).limit(1);
    const [program] = await tx.select().from(schema.departments).where(eq(schema.departments.code, "baun-muhendislik-fakultesi-bilgisayar-muhendisligi"));
    if (!event || existing || event.status !== "published" || !program) return false;
    const at = (days: number, hours = 0) => new Date(now.getTime() + days * day + hours * 60 * minute);

    const categories = await tx.select().from(schema.eventCategories).where(eq(schema.eventCategories.eventId, eventId));
    const category = (code: string) => categories.find((row) => row.code === code)!.id;
    const [form] = await tx.select().from(schema.formVersions).where(eq(schema.formVersions.eventId, eventId));
    const [teamRule] = await tx.select().from(schema.teamRules).where(eq(schema.teamRules.eventId, eventId)).limit(1);

    // Katılımcılar: başvuru, doğrulama, kabul ve onaylanmış davet zinciri eksiksiz kurulur.
    const added = await tx.insert(schema.users).values(mates.map(({ name }, index) => ({
      name, email: `uye-${index + 1}@gamejam.example.test`, emailVerified: true }))).returning({ id: schema.users.id, name: schema.users.name, email: schema.users.email });
    const members = [{ id: participant, name: "Demo participant", email: "participant@gamejam.example.test", category: "programmer" },
      ...added.map((user, index) => ({ ...user, category: mates[index].category }))];
    for (const [index, member] of members.entries()) {
      const number = String(980000000 + index + 1);
      const [student] = await tx.insert(schema.studentIdentities).values({ studentNumberHash: studentHash(number), studentNumberCiphertext: seal(number, "student_number") }).returning();
      const bytes = await applicantDocument({ name: member.name, program: program.name, classYear: 2 + index % 2, gpa: "3.10" });
      const [file] = await tx.insert(schema.files).values({ eventId, bytes: BigInt(bytes.length), storageKey: `demo-transcripts/aday/atolye-${index + 1}.pdf`, originalName: "transkript.pdf",
        mimeType: "application/pdf", sha256: createHash("sha256").update(bytes).digest("hex"), access: "private", scanState: "clean" }).returning();
      const [application] = await tx.insert(schema.applications).values({ eventId, formVersionId: form.id, categoryId: category(member.category), studentId: student.id, userId: member.id,
        email: member.email, fullName: member.name, phone: "0000000000", departmentId: program.id, classYear: 2 + index % 2, gpa: "3.10", extractedGpa: "3.10", transcriptId: file.id,
        emailVerifiedAt: at(-13), submittedAt: at(-13), updatedAt: at(-13), status: "accepted" }).returning();
      await tx.insert(schema.studentVerifications).values({ eventId, applicationId: application.id, reviewerId: organizer, evidenceId: file.id, status: "verified", reason: "Kurgu belge", reviewedAt: at(-12) });
      const [decision] = await tx.insert(schema.selectionDecisions).values({ eventId, applicationId: application.id, actorId: organizer, status: "accepted", reason: "Atölye katılımcısı" }).returning();
      await tx.insert(schema.invitations).values({ eventId, applicationId: application.id, decisionId: decision.id, status: "confirmed", issuedAt: at(-12), respondedAt: at(-11), expiresAt: at(-10) });
      await tx.insert(schema.eventRoles).values({ eventId, userId: member.id, role: "participant" }).onConflictDoNothing();
    }

    // Eğitimler, yoklama ve hakediş
    const sessions = await tx.insert(schema.trainingSessions).values([
      { eventId, title: "Oyun döngüsü ve prototip", description: "Fikirden oynanır ilk sürüme. Kâğıt prototip ve tek mekanik.", location: "Bilgisayar Laboratuvarı 1", startsAt: at(-6), endsAt: at(-6, 2), plannedMinutes: 120, actualMinutes: 120 },
      { eventId, title: "Sahne, ışık ve ses", description: "Atmosferi az malzemeyle kurmak.", location: "Bilgisayar Laboratuvarı 1", startsAt: at(-3), endsAt: at(-3, 2), plannedMinutes: 120, actualMinutes: 105 },
      { eventId, title: "Oyuncu testi", description: "Gözlem, not alma ve öncelik sıralama.", location: "Seminer Salonu", startsAt: at(2), endsAt: at(2, 2), plannedMinutes: 120 },
      { eventId, title: "Yayın hazırlığı", description: "Web paketi, kapak ve oynanış talimatları.", location: "Çevrim içi", startsAt: at(6), endsAt: at(6, 1.5), plannedMinutes: 90 },
    ]).returning();
    const assignments = await tx.insert(schema.trainingAssignments).values(sessions.flatMap(({ id: sessionId }, index) => [
      { eventId, sessionId, instructorId: instructor, role: "instructor" as const },
      ...(index < 2 ? [{ eventId, sessionId, instructorId: assistant, role: "assistant" as const }] : []),
    ])).returning();
    const rates = await tx.insert(schema.trainingRates).values(assignments.map((row) => ({ eventId, assignmentId: row.id, currency: "TRY",
      rateMinor: row.role === "instructor" ? 60_000n : 35_000n, effectiveAt: at(-12) }))).returning();
    const [budget] = await tx.insert(schema.budgets).values({ eventId, currency: "TRY", plannedMinor: 2_500_000n }).returning();
    const [support, catering, teaching] = await tx.insert(schema.budgetCategories).values([
      { eventId, budgetId: budget.id, label: "Sponsor desteği", direction: "income" }, { eventId, budgetId: budget.id, label: "İkram", direction: "expense" },
      { eventId, budgetId: budget.id, label: "Eğitmen hakedişi", direction: "expense" }]).returning();
    const partners = await tx.insert(schema.sponsors).values([
      { eventId, name: "Kurgu Yazılım Atölyesi", category: "Ana destekçi", cashMinor: 1_500_000n, currency: "TRY", inKindDescription: "" },
      { eventId, name: "Örnek Baskı Evi", category: "Ayni destek", cashMinor: 0n, currency: "TRY", inKindDescription: "Afiş ve yaka kartı baskısı" }]).returning();
    await tx.insert(schema.budgetEntries).values([
      { eventId, categoryId: support.id, sponsorId: partners[0].id, description: "Ana destekçi ödemesi", amountMinor: 1_500_000n, bookedAt: at(-9) },
      { eventId, categoryId: catering.id, description: "İlk eğitim ikramı", amountMinor: 184_050n, bookedAt: at(-6) }]);
    for (const [index, assignment] of assignments.entries()) {
      const session = sessions.find((row) => row.id === assignment.sessionId)!;
      const rate = rates.find((row) => row.assignmentId === assignment.id)!;
      if (session.actualMinutes === null) continue;
      const paid = index === 0;
      const [payout] = await tx.insert(schema.payouts).values({ eventId, assignmentId: assignment.id, rateId: rate.id, version: 1, approvedMinutes: session.actualMinutes, hourlyRateMinor: rate.rateMinor,
        amountMinor: calculatePayout(rate.rateMinor, session.actualMinutes), currency: "TRY", approvedBy: organizer, approvedAt: at(-2), status: paid ? "paid" : "approved", paidAt: paid ? at(-1) : null }).returning();
      if (paid) await tx.insert(schema.budgetEntries).values({ eventId, categoryId: teaching.id, payoutId: payout.id, description: `${session.title} eğitmen hakedişi`, amountMinor: payout.amountMinor, bookedAt: at(-1) });
    }
    await tx.insert(schema.attendance).values(sessions.slice(0, 2).flatMap((session, round) => members.map((member, index) => ({ eventId, sessionId: session.id, userId: member.id,
      status: round === 1 && index === 3 ? "absent" as const : index === 4 ? "late" as const : "present" as const, source: "manual" as const, recordedAt: session.startsAt }))));
    await tx.insert(schema.trainingMaterials).values({ eventId, sessionId: sessions[0].id, authorId: instructor, label: "Godot başlangıç belgeleri", url: "https://docs.godotengine.org/" });
    const [question] = await tx.insert(schema.trainingQuestions).values({ eventId, sessionId: sessions[0].id, authorId: participant, body: "Prototipte ses kullanmak için erken mi?", createdAt: at(-5) }).returning();
    await tx.insert(schema.trainingAnswers).values({ eventId, questionId: question.id, authorId: instructor, body: "Tek bir geri bildirim sesi ekle. Oyuncunun ne yaptığını anlamasına çok yardım eder.", createdAt: at(-5, 2) });
    await tx.insert(schema.trainingFeedback).values({ eventId, sessionId: sessions[0].id, authorId: participant, rating: 5, comment: "Kâğıt prototip bölümü çok işe yaradı." });

    // Yarışma açıktır; teslim ve jüri ekranları denenebilir.
    await tx.update(schema.jamSettings).set({ revealAt: at(-1), deadline: at(45) }).where(eq(schema.jamSettings.eventId, eventId));
    await tx.update(schema.eventPhases).set({ startsAt: at(-1), endsAt: at(45) }).where(and(eq(schema.eventPhases.eventId, eventId), eq(schema.eventPhases.kind, "jam")));
    const [generation] = await tx.insert(schema.teamGenerations).values({ eventId, teamRuleId: teamRule.id, actorId: organizer, state: "published", randomSeed: "demo-workshop" }).returning();
    const teams = await tx.insert(schema.teams).values([
      { eventId, generationId: generation.id, slug: "fener", name: "Fener Ekibi", description: "Karanlıkta yol bulan kısa bir keşif oyunu yapıyoruz." },
      { eventId, generationId: generation.id, slug: "yanki", name: "Yankı Ekibi", description: "Sesle ilerleyen bir bulmaca." }]).returning();
    const rosters = [[members[0], members[1], members[2]], [members[3], members[4], members[5]]];
    await tx.insert(schema.teamMembers).values(teams.flatMap((team, index) => rosters[index].map((member) => ({ eventId, teamId: team.id, userId: member.id,
      categoryId: category(member.category), roleLabel: member.category === "designer" ? "Görsel tasarım" : "Oynanış programlama", joinedAt: at(-4) }))));
    await tx.insert(schema.teamTasks).values([
      { eventId, teamId: teams[0].id, assignedTo: participant, title: "Fener ışığını ekle", description: "Işık oyuncuyu izlesin.", status: "done" },
      { eventId, teamId: teams[0].id, assignedTo: added[1].id, title: "Mağara duvarları", description: "Üç farklı parça yeterli.", status: "in_progress", dueAt: at(3) },
      { eventId, teamId: teams[0].id, title: "Oynanış videosu", description: "En fazla bir dakika.", status: "open", dueAt: at(10) },
      { eventId, teamId: teams[1].id, assignedTo: added[2].id, title: "Yankı süresini ayarla", description: "Oyuncu testinden sonra.", status: "open" }]);
    await tx.insert(schema.devlogPosts).values({ eventId, teamId: teams[0].id, authorId: participant, title: "İlk oynanır sürüm", body: "Karakter hareket ediyor ve fener çalışıyor. Bir sonraki adım engeller." });
    const [request] = await tx.insert(schema.supportRequests).values({ eventId, teamId: teams[0].id, requesterId: participant, subject: "Web paketi açılmıyor", status: "open" }).returning();
    await tx.insert(schema.supportMessages).values({ eventId, requestId: request.id, authorId: participant, body: "Paketi yükledik ama index.html alt klasörde kalıyor. Nasıl düzenleyelim?" });

    const games = await tx.insert(schema.games).values([
      { eventId, teamId: teams[0].id, slug: "fenerin-izi", title: "Fenerin İzi" }, { eventId, teamId: teams[1].id, slug: "yanki-odasi", title: "Yankı Odası" }]).returning();
    const [draft, sealed] = await tx.insert(schema.submissions).values([
      { eventId, gameId: games[0].id, authorId: participant, version: 1, title: "Fenerin İzi", genre: "Keşif", engine: "Godot", description: "Sönmekte olan bir fenerle mağaradan çıkış ara.", instructions: "Ok tuşlarıyla yürü, boşlukla feneri kıs." },
      { eventId, gameId: games[1].id, authorId: added[2].id, version: 1, title: "Yankı Odası", genre: "Bulmaca", engine: "Unity", description: "Duvarları görmeden, yankıyı dinleyerek odanın çıkışını bul.", instructions: "Fareyle yön seç, tıklayarak ses gönder." }]).returning();
    await tx.insert(schema.submissionMembers).values([draft, sealed].flatMap((submission, index) => rosters[index].map((member) => ({ eventId, submissionId: submission.id, userId: member.id,
      publicName: member.name, contribution: member.category === "designer" ? "Görsel tasarım" : "Oynanış programlama" }))));
    await tx.insert(schema.submissionTechnologies).values([{ eventId, submissionId: draft.id, name: "Godot" }, { eventId, submissionId: sealed.id, name: "Unity" }, { eventId, submissionId: sealed.id, name: "FMOD" }]);
    const [selection] = await tx.insert(schema.jurySelections).values({ eventId, gameId: games[1].id, submissionId: sealed.id, selectedBy: organizer }).returning();
    await tx.insert(schema.gamePublications).values({ eventId, gameId: games[1].id, submissionId: sealed.id, approvedBy: organizer, publishedAt: at(-0.5) });
    const [award] = await tx.insert(schema.awardCategories).values([
      { eventId, name: "En iyi oyun", kind: "jury" as const, tieBreakRule: "shared_rank" as const, resultsAt: at(47) },
      { eventId, name: "Halkın seçimi", kind: "public_vote" as const, tieBreakRule: "shared_rank" as const, publicVoteStartsAt: at(-0.5), publicVoteEndsAt: at(46), resultsAt: at(47) }]).returning();
    const [rubric] = await tx.insert(schema.juryRubrics).values({ eventId, awardId: award.id, version: 1, publishedAt: at(-1) }).returning();
    await tx.insert(schema.juryCriteria).values([["Oynanış", "40"], ["Temaya uygunluk", "30"], ["Görsel ve ses", "30"]].map(([label, weight]) => ({ eventId, rubricId: rubric.id, label, weight, minScore: "0", maxScore: "10" })));
    await tx.insert(schema.juryAssignments).values({ eventId, jurorId: juror, selectionId: selection.id, rubricId: rubric.id });

    // Duyuru, organizasyon ve belge ekranları
    const [notice] = await tx.insert(schema.announcements).values({ eventId, authorId: organizer, title: "Yarışma teması açıklandı", body: "Takım çalışma alanında temayı ve teslim kurallarını görebilirsin.", publishAt: at(-1), emailEnabled: false, public: true }).returning();
    await tx.insert(schema.announcementRoles).values({ eventId, announcementId: notice.id, role: "participant" });
    await tx.insert(schema.notifications).values(members.map((member) => ({ eventId, userId: member.id, announcementId: notice.id, kind: "announcement", body: `${notice.title}\n${notice.body}`, visibleAt: at(-1) })));
    await tx.insert(schema.reminderRules).values([{ eventId, triggerKind: "training" as const, minutesBefore: 1440, enabled: true }, { eventId, triggerKind: "submission" as const, minutesBefore: 1440, enabled: true }]);
    await tx.insert(schema.eventFaqs).values([["Bilgisayarımı getirmeli miyim?", "Laboratuvarda bilgisayar var. Kendi bilgisayarınla da çalışabilirsin."], ["Hangi oyun motorunu kullanmalıyım?", "Motor seçimi serbest. Web paketi hazırlarsan oyunun tarayıcıda açılır."]]
      .map(([q, answer], position) => ({ eventId, question: q, answer, position })));
    await tx.insert(schema.eventPeople).values([
      { eventId, userId: instructor, roleLabel: "Eğitmen", publicName: "Kurgu Eğitmen", bio: "Prototip ve oyuncu testi", position: 0 },
      { eventId, userId: juror, roleLabel: "Jüri", publicName: "Kurgu Jüri", bio: "Bağımsız oyun geliştirme", position: 1 }]);
    const [tablet] = await tx.insert(schema.inventoryItems).values([{ eventId, name: "Çizim tableti", quantity: 4, description: "Kalem ve kablo birlikte" }, { eventId, name: "Kulaklık", quantity: 12, description: "" }]).returning();
    await tx.insert(schema.inventoryAllocations).values({ eventId, inventoryId: tablet.id, teamId: teams[0].id, quantity: 1 });
    const [room] = await tx.insert(schema.workspaces).values({ eventId, name: "Laboratuvar 1", location: "Mühendislik Fakültesi", capacity: 24 }).returning();
    await tx.insert(schema.workspaceAllocations).values({ eventId, workspaceId: room.id, teamId: teams[0].id, startsAt: at(2, 3), endsAt: at(2, 6) });
    await tx.insert(schema.cateringPlans).values({ eventId, label: "Oyuncu testi ikramı", scheduledAt: at(2, 1), servings: 12, notes: "İki vejetaryen seçenek" });
    await tx.insert(schema.organizerTasks).values([{ eventId, assignedTo: organizer, title: "Jüri takvimini paylaş", description: "Sonuç tarihinden bir hafta önce.", state: "open" as const, dueAt: at(30) },
      { eventId, assignedTo: organizer, title: "Yaka kartlarını bastır", description: "Liste kesinleşti.", state: "done" as const }]);
    const [template] = await tx.insert(schema.certificateTemplates).values({ eventId, kind: "participant", version: 1, label: "Atölye katılım belgesi", layout: {}, attendanceMin: "80" }).returning();
    await tx.insert(schema.certificates).values({ eventId, templateId: template.id, userId: participant, displayName: "Demo Katılımcı", verificationCode: randomBytes(18).toString("base64url"), issuedAt: at(-1) });
    const ideas = await tx.select().from(schema.creativeFields).where(and(eq(schema.creativeFields.eventId, eventId))).orderBy(asc(schema.creativeFields.position));
    const answers = { concept: ["Fener", "Yankı"], color: ["#65F8BE", "#BCA4FF"], sentence: ["Işık söndüğünde yolu ses gösterir."] };
    const used = { concept: 0, color: 0, sentence: 0 };
    if (ideas.length) await tx.insert(schema.creativeInputs).values(ideas.map((field) => ({ eventId, fieldId: field.id, userId: added[0].id, value: answers[field.kind][used[field.kind]++ % answers[field.kind].length] })));
    await tx.insert(schema.auditEntries).values([
      { eventId, actorId: organizer, action: "team.publish", resourceType: "team_generation", resourceId: generation.id },
      { eventId, actorId: organizer, action: "payout.pay", resourceType: "event", resourceId: eventId, reason: "Kurgu örnek ödeme" }]);
    return true;
  });
}

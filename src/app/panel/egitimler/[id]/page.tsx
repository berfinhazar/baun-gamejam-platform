import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Shell } from "../../../../components/shell";
import { ActionForm } from "../../../../components/action-form";
import { getDb } from "../../../../db/client";
import { events, trainingAnswers, trainingAssignments, trainingFeedback, trainingMaterials, trainingQuestions, trainingSessions } from "../../../../db/schema";
import { getActor } from "../../../../modules/identity/access";
import { classroomAction } from "../../../../modules/training/classroom";

export default async function Classroom({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [record] = await db.select({ session: trainingSessions, timezone: events.timezone }).from(trainingSessions)
    .innerJoin(events, eq(events.id, trainingSessions.eventId)).where(and(eq(trainingSessions.id, id), eq(events.status, "published")));
  if (!record) notFound();
  const { session } = record;
  const roles = actor.roles.filter(({ eventId }) => eventId === session.eventId).map(({ role }) => role);
  const participant = roles.includes("participant");
  const assigned = await db.select({ role: trainingAssignments.role }).from(trainingAssignments)
    .where(and(eq(trainingAssignments.sessionId, id), eq(trainingAssignments.instructorId, actor.userId)));
  const staff = roles.includes("organizer") || assigned.some(({ role }) => roles.includes(role));
  if (!participant && !staff) notFound();
  const [materials, questions, [feedback]] = await Promise.all([
    db.select({ id: trainingMaterials.id, label: trainingMaterials.label, url: trainingMaterials.url, fileId: trainingMaterials.fileId }).from(trainingMaterials).where(eq(trainingMaterials.sessionId, id)).limit(100),
    db.select().from(trainingQuestions).where(eq(trainingQuestions.sessionId, id)).orderBy(desc(trainingQuestions.createdAt)).limit(30),
    db.select().from(trainingFeedback).where(and(eq(trainingFeedback.sessionId, id), eq(trainingFeedback.authorId, actor.userId))).limit(1),
  ]);
  const answers = questions.length ? await db.select().from(trainingAnswers)
    .where(inArray(trainingAnswers.questionId, questions.map(({ id: questionId }) => questionId))).orderBy(asc(trainingAnswers.createdAt)).limit(200) : [];
  const safe = z.url({ protocol: /^https$/ });
  function scope(operation: string) {
    return <><input type="hidden" name="operation" value={operation} /><input type="hidden" name="sessionId" value={id} /></>;
  }
  return <Shell signedIn><h1 className="page-title">{session.title}</h1>
    <p>{session.startsAt.toLocaleString("tr", { timeZone: record.timezone })} · {session.location}</p><p>{session.description}</p>
    <div className="grid-cards">
      <section className="card"><h2>Materyaller</h2>
        {materials.length ? <ul className="list">{materials.map(({ id: key, label, url, fileId }) => fileId ? <li key={key}><a className="underline" href={`/api/dosya/${fileId}`}>{label}</a><small>Dosya</small></li>
          : url && safe.safeParse(url).success && <li key={key}><a className="underline" href={url} rel="noreferrer">{label}</a><small>Bağlantı</small></li>)}</ul> : <p>Henüz materyal paylaşılmadı.</p>}
        {staff && <ActionForm action={classroomAction} label="Materyali paylaş">{scope("material")}
          <label>Başlık<input name="label" maxLength={180} required /></label><label>Bağlantı<input type="url" name="url" placeholder="https://" /></label>
          <label>veya dosya (PDF, PPTX, ZIP, MP4, görsel, en fazla 10 MB)<input type="file" name="file" accept=".pdf,.pptx,.zip,.mp4,image/jpeg,image/png,image/webp" /></label>
        </ActionForm>}
      </section>
      <section className="card"><h2>Soru ve yanıtlar</h2>
        {participant && <ActionForm action={classroomAction} label="Soru gönder">{scope("question")}
          <label>Soru<textarea name="body" required maxLength={6000} /></label>
        </ActionForm>}
        <ul className="list">{questions.map((question) => <li key={question.id}><p>{question.body}</p>
          <ul className="list">{answers.filter(({ questionId }) => questionId === question.id).map((answer) => <li key={answer.id}>{answer.body}</li>)}</ul>
          {staff && <ActionForm action={classroomAction} label="Yanıtla">{scope("answer")}<input name="questionId" type="hidden" value={question.id} />
            <label>Yanıt<textarea name="body" required maxLength={6000} /></label>
          </ActionForm>}
        </li>)}</ul>
      </section>
      {participant && session.endsAt <= new Date() && <section className="card"><h2>Eğitimi değerlendir</h2>
        <ActionForm action={classroomAction} label="Değerlendirmeyi kaydet">{scope("feedback")}
          <label>Puan (1–5)<input type="number" min={1} max={5} name="rating" defaultValue={feedback?.rating} required /></label>
          <label>Yorum<textarea name="comment" maxLength={1000} defaultValue={feedback?.comment ?? ""} /></label>
        </ActionForm></section>}
    </div>
  </Shell>;
}

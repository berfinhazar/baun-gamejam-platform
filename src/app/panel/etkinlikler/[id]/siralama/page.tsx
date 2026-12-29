import { and, count, desc, eq, gt, inArray, or } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "../../../../../components/action-form";
import { CandidateAnswers } from "../../../../../components/candidate-answers";
import { ScoringRefresh, SelectionBar } from "../../../../../components/selection-bar";
import { EventNav } from "../../../../../components/event-nav";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { aiAssessmentScores, aiAssessments, eventCategories, events, files, invitations, applications, outboxMessages, selectionCriteria } from "../../../../../db/schema";
import { reviewEvidence } from "../../../../../modules/admissions/actions";
import { decideSelected, retryMail, startScoring } from "../../../../../modules/admissions/ai-actions";
import { scoringEnabled } from "../../../../../modules/admissions/openai";
import { latestRule, rankedCandidates } from "../../../../../modules/admissions/ranked-list";
import { getActor } from "../../../../../modules/identity/access";
import { canAccess } from "../../../../../modules/identity/policy";
import "./ranking.css";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ aday?: string }> };
type Candidate = Awaited<ReturnType<typeof rankedCandidates>>[number];

const errors: Record<string, string> = {
  KEY_INVALID: "OpenAI anahtarı kabul edilmedi.", QUOTA: "OpenAI hesabının bakiyesi yetersiz.",
  RATE_LIMIT: "OpenAI istek sınırına takıldı.", UNAVAILABLE: "OpenAI servisine ulaşılamadı.",
  LIMIT: "Yapay zekâ kullanım sınırı doldu, daha sonra yeniden denenir.",
  REFUSED: "Model bu başvuruyu puanlamadı.", INVALID_OUTPUT: "Model geçerli bir puan döndürmedi.",
};
const statuses: Record<string, string> = { accepted: "Kabul edildi", waitlisted: "Yedek", rejected: "Reddedildi", withdrawn: "Geri çekildi" };
const mail: Record<string, string> = { pending: "E-posta sırada", processing: "E-posta gönderiliyor", sent: "E-posta gönderildi", failed: "E-posta gönderilemedi" };
const points = (value: number) => value.toLocaleString("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function scoreNote(row: Candidate) {
  if (row.human !== null) return `${row.reviews} hoca değerlendirmesi`;
  if (row.aiState === "done") return "Yapay zekâ önerisi";
  if (row.aiState === "queued" || row.aiState === "processing") return "Puanlanıyor…";
  if (row.aiState === "failed") return errors[row.aiError ?? ""] ?? "Puanlanamadı.";
  return row.consent ? "Puan bekliyor" : "Yapay zekâ onayı yok, elle puanla";
}

export default async function RankingPage({ params, searchParams }: Props) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) notFound();
  const db = getDb();
  const [event] = await db.select().from(events).where(eq(events.id, id));
  if (!event) notFound();
  const rule = await latestRule(db, id);
  const [criteria, list, categories, occupied, details, deliveries] = await Promise.all([
    rule ? db.select().from(selectionCriteria).where(eq(selectionCriteria.ruleVersionId, rule.id)).orderBy(selectionCriteria.label) : [],
    rankedCandidates(db, event, rule),
    db.select().from(eventCategories).where(eq(eventCategories.eventId, id)).orderBy(desc(eventCategories.capacity), eventCategories.label),
    db.select({ categoryId: applications.categoryId, seats: count() }).from(invitations)
      .innerJoin(applications, eq(applications.id, invitations.applicationId))
      .where(and(eq(invitations.eventId, id), or(eq(invitations.status, "confirmed"),
        and(eq(invitations.status, "pending"), gt(invitations.expiresAt, new Date())))))
      .groupBy(applications.categoryId),
    rule ? db.select({ assessmentId: aiAssessmentScores.assessmentId, criterionId: aiAssessmentScores.criterionId,
      score: aiAssessmentScores.score, reason: aiAssessmentScores.reason, quote: aiAssessmentScores.quote })
      .from(aiAssessmentScores).innerJoin(aiAssessments, eq(aiAssessments.id, aiAssessmentScores.assessmentId))
      .where(and(eq(aiAssessments.eventId, id), eq(aiAssessments.ruleVersionId, rule.id))) : [],
    db.select({ applicationId: invitations.applicationId, state: outboxMessages.state }).from(outboxMessages)
      .innerJoin(invitations, eq(invitations.id, outboxMessages.invitationId))
      .where(eq(outboxMessages.eventId, id)).orderBy(desc(invitations.issuedAt)),
  ]);
  const locked = event.status !== "published" || Boolean(event.selectionFinalizedAt);
  const groups = categories.map(category => {
    const taken = occupied.find(row => row.categoryId === category.id)?.seats ?? 0;
    return { id: category.id, label: category.label, capacity: category.capacity, taken, free: Math.max(0, category.capacity - taken),
      rows: list.filter(row => row.categoryId === category.id) };
  });
  const active = list.filter(row => row.aiState === "queued" || row.aiState === "processing").length;
  const failed = list.filter(row => row.aiState === "failed").length;
  const missing = list.filter(row => row.open && row.consent && !row.aiState).length;
  const withoutConsent = list.filter(row => row.open && !row.consent && row.human === null).length;
  const wanted = z.uuid().safeParse((await searchParams).aday).data;
  const opened = list.find(row => row.id === wanted);
  const [document] = opened ? await db.select({ key: files.storageKey }).from(files).where(inArray(files.id, [opened.transcriptId])) : [];
  const enabled = scoringEnabled();

  return <Shell signedIn>
    {(active > 0 || (missing > 0 && enabled)) && !locked && <ScoringRefresh />}
    <header className="selection-mast">
      <Link href="/hoca" className="world-text-link">← Hoca paneli</Link>
      <p>{event.title}</p>
      <h1 className="page-title">Aday sıralaması</h1>
      <p>Adaylar iyiden kötüye sıralanır. Yapay zekâ puanı öneridir. Kendi puanını kaydettiğin adayda senin puanın geçerli olur. Kabul e-postası yalnızca sen onayladıktan sonra gönderilir.</p>
      <dl className="rank-stats">
        <div><dt>Başvuru</dt><dd>{list.length}</dd></div>
        <div><dt>Kontenjan</dt><dd>{groups.reduce((sum, group) => sum + group.capacity, 0)}</dd></div>
        <div><dt>Puanlanan</dt><dd>{list.filter(row => row.total !== null).length}</dd></div>
        <div><dt>Kabul edilen</dt><dd>{list.filter(row => row.status === "accepted").length}</dd></div>
      </dl>
    </header>
    <EventNav id={id} current="/siralama" />

    <section className="card stack" aria-labelledby="puanlama">
      <h2 id="puanlama">Yapay zekâ ile puanlama</h2>
      <p>{criteria.length ? criteria.map(item => `${item.label} %${Number(item.weight)}`).join(" · ") : "Henüz ölçüt yayınlanmadı."} <Link className="underline" href={`/panel/etkinlikler/${id}/basvurular`}>Ölçütleri düzenle</Link></p>
      <p>Yeni başvurular geldiği anda kendiliğinden puanlanır. Ölçütleri değiştirirsen bütün liste yeni ölçütlerle yeniden puanlanır.</p>
      <p>Gönderilen: motivasyon, deneyim, araçlar, GANO, kategori ve herkese açık GitHub depolarının özeti. Gönderilmeyen: ad, öğrenci numarası, iletişim bilgileri, bölüm ve transkript dosyası.</p>
      {active > 0 && <p className="action-pending" role="status"><span aria-hidden="true" />{active} başvuru puanlanıyor. Liste kendiliğinden yenilenir.</p>}
      {failed > 0 && <p className="pick-warning">{failed} başvuru puanlanamadı. Sistem on dakikada bir yeniden dener, beklemeden de başlatabilirsin.</p>}
      {withoutConsent > 0 && <p>{withoutConsent} aday yapay zekâ onayı vermedi. Bu adayları <Link className="underline" href={`/panel/etkinlikler/${id}/basvurular?unscored=1#adaylar`}>elle puanla</Link>.</p>}
      {!active && missing > 0 && enabled && <p role="status">{missing} başvuru sırada. Puanlama arka planda sürer.</p>}
      {!enabled ? <p className="pick-warning">Yapay zekâ bağlantısı kurulmadı. Sunucuda OPENAI_API_KEY tanımlanana kadar adayları elle puanlayabilirsin.</p>
        : !locked && failed > 0 && <ActionForm action={startScoring} label="Şimdi yeniden dene">
          <input type="hidden" name="eventId" value={id} />
        </ActionForm>}
    </section>

    {opened && <section className="card stack rank-open" id="aday" aria-labelledby="aday-baslik">
      <div className="selection-candidate-head"><h2 id="aday-baslik">{opened.name}</h2><Link className="world-text-link" href="?#liste" scroll={false}>Kapat</Link></div>
      <p>{opened.department} · {opened.classYear}. sınıf · {opened.category} · GANO {opened.gpa === null ? "okunamadı" : Number(opened.gpa).toLocaleString("tr-TR", { minimumFractionDigits: 2 })}</p>
      <CandidateAnswers applicationId={opened.id} eventId={id} />
      {document?.key.startsWith("discarded/") ? <p>Transkript dosyası saklanmadı. Asıl belgeyi ayrıca incele.</p>
        : <Link className="underline" prefetch={false} href={`/api/transkript/${opened.id}`}>Transkripti indir</Link>}
      {!locked && opened.open && <ActionForm key={opened.transcriptId} action={reviewEvidence} label="Belge incelemesini kaydet">
        <input type="hidden" name="eventId" value={id} /><input type="hidden" name="applicationId" value={opened.id} />
        <input type="hidden" name="transcriptId" value={opened.transcriptId} />
        <label>Belgedeki GANO<input name="confirmedGpa" inputMode="decimal" maxLength={6} defaultValue={opened.gpa === null ? "" : String(Number(opened.gpa)).replace(".", ",")} /></label>
        <label>Belge kararı<select name="decision" defaultValue="verified"><option value="verified">Öğrencilik doğrulandı</option><option value="additional_evidence">Ek belge gerekli</option></select></label>
        <label>Gerekçe<input name="reason" minLength={3} maxLength={1500} required /></label>
      </ActionForm>}
    </section>}

    <div id="liste" className="stack rank-groups">
      {!list.length && <p>Henüz başvuru yok.</p>}
      {groups.filter(group => group.rows.length).map(group => <section key={group.id} aria-labelledby={"grup-" + group.id}>
        <h2 id={"grup-" + group.id}>{group.label} <small>{group.taken} / {group.capacity} yer dolu · {group.rows.length} başvuru</small></h2>
        <ol className="rank-list">{group.rows.map(row => {
          const delivery = deliveries.find(item => item.applicationId === row.id)?.state;
          const parts = details.filter(item => item.assessmentId === row.assessmentId);
          return <li key={row.id} data-status={row.status} data-cut={row.rank === group.capacity || undefined}>
            <div className="rank-row">
              {!locked && row.open ? <label className="rank-check"><input type="checkbox" name="aday" value={row.id} form="secim-formu"
                data-group={group.id} data-ready={row.ready} data-ranked={row.rank !== null} aria-label={`${row.name} adayını seç`} /></label> : <span aria-hidden="true" />}
              <span className="rank-number">{row.rank ?? "–"}</span>
              <div className="rank-person"><strong>{row.name}</strong>
                <small>{row.department} · {row.classYear}. sınıf · GANO {row.gpa === null ? "yok" : Number(row.gpa).toLocaleString("tr-TR", { minimumFractionDigits: 2 })}</small></div>
              <div className="rank-score"><strong>{row.total === null ? "–" : points(row.total)}</strong><small>{scoreNote(row)}{row.bonus > 0 && row.total !== null ? ` · +${row.bonus} bonus` : ""}</small></div>
              <p className="rank-tags">
                {statuses[row.status] && <span data-tone={row.status}>{statuses[row.status]}</span>}
                {row.status === "accepted" && delivery && <span data-tone={delivery === "failed" ? "warn" : undefined}>{mail[delivery]}</span>}
                {row.open && !row.ready && <span data-tone="warn">Belge doğrulanmadı</span>}
                {row.aiFlags?.includes("instruction_attempt") && <span data-tone="warn">Metin modeli yönlendirmeye çalışıyor olabilir</span>}
              </p>
            </div>
            <details><summary>Gerekçe ve başvuru</summary>
              {row.aiState === "done" && <>
                <p>{row.aiSummary}</p>
                <dl className="rank-reasons">{criteria.map(item => {
                  const part = parts.find(score => score.criterionId === item.id);
                  return part && <div key={item.id}><dt>{item.label} <strong>{points(Number(part.score))} / {Number(item.maxScore)}</strong></dt>
                    <dd>{part.reason}{part.quote && <q>{part.quote}</q>}</dd></div>;
                })}</dl>
                <small>Yapay zekâ önerisi {points(row.aiScore ?? 0)}{row.human !== null && ` · Hoca puanı ${points(row.human)}`} · {row.aiModel}{row.githubState === "unavailable" ? " · GitHub okunamadı, puan düşürmedi" : row.githubState === "none" ? " · GitHub bağlantısı yok" : " · GitHub okundu"}</small>
              </>}
              <Link className="world-text-link" href={`?aday=${row.id}#aday`}>Yanıtları ve belgeyi aç</Link>
              {!locked && row.status === "accepted" && delivery === "failed" && <ActionForm action={retryMail} label="E-postayı yeniden gönder">
                <input type="hidden" name="eventId" value={id} /><input type="hidden" name="applicationId" value={row.id} />
              </ActionForm>}
            </details>
          </li>;
        })}</ol>
      </section>)}
    </div>
    {!locked && list.some(row => row.open) && <SelectionBar action={decideSelected} eventId={id}
      groups={groups.map(({ id: key, label, free }) => ({ id: key, label, free }))} />}
    {event.selectionFinalizedAt && <p>Seçim kesinleşti. Yeni karar verilemez.</p>}
  </Shell>;
}

import { and, count, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { localEvidence, reviewText } from "../../../../../modules/admissions/assistant";
import { CandidateAnswers } from "../../../../../components/candidate-answers";
import { previewSelection } from "../../../../../modules/admissions/final-list";
import { DomainError } from "../../../../../modules/events/service";
import { ActionForm } from "../../../../../components/action-form";
import { SelectionRuleFields } from "../../../../../components/selection-rule-fields";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { applicationAnswers, formFields, applications, departments, eventCategories, events, faculties, invitations, outboxMessages, studentVerifications } from "../../../../../db/schema";
import { currentSelection, ownScores, selectionScores, wasRejectedBefore } from "../../../../../modules/admissions/ranking";
import { confirmSelection, publishSelectionRules, scoreApplicant } from "../../../../../modules/admissions/selection";
import { decide, reviewEvidence } from "../../../../../modules/admissions/actions";
import { getActor } from "../../../../../modules/identity/access";
import { canAccess } from "../../../../../modules/identity/policy";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ preview?: string; category?: string; faculty?: string; department?: string; year?: string; minGpa?: string; maxGpa?: string; status?: string; evidence?: string; previous?: string; unscored?: string; page?: string }> };
export default async function ApplicationsPage({ params, searchParams }: Props) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !canAccess(actor, { kind: "event", eventId: id })) notFound();

  const db = getDb();
  const filters = await searchParams;
  const category = z.uuid().safeParse(filters.category);
  const faculty = z.uuid().safeParse(filters.faculty);
  const department = z.uuid().safeParse(filters.department);
  const year = z.coerce.number().int().min(1).max(20).safeParse(filters.year || undefined);
  const gpa = z.coerce.number().min(0).max(4);
  const minGpa = gpa.safeParse(filters.minGpa || undefined);
  const maxGpa = gpa.safeParse(filters.maxGpa || undefined);
  const status = z.enum(applications.status.enumValues).safeParse(filters.status);
  const evidence = z.enum(["pending", "verified", "additional_evidence", "rejected"]).safeParse(filters.evidence);
  const verification = sql<string>`coalesce((select v.status from ${studentVerifications} v
    where v.application_id = ${applications.id} and v.evidence_id = ${applications.transcriptId}
    order by v.reviewed_at desc, v.id desc limit 1), 'pending')`;
  const parsedPage = z.coerce.number().int().min(1).max(100000000).safeParse(filters.page ?? "1");
  const page = parsedPage.success ? parsedPage.data : 1;
  const [[event], selection, categories, facultyOptions, departmentOptions] = await Promise.all([
    db.select({ title: events.title, year: events.year, finalized: events.selectionFinalizedAt, status: events.status }).from(events).where(eq(events.id, id)),
    currentSelection(id),
    db.select({ id: eventCategories.id, label: eventCategories.label, capacity: eventCategories.capacity })
      .from(eventCategories).where(eq(eventCategories.eventId, id)).orderBy(eventCategories.label),
    db.select({ id: faculties.id, name: faculties.name }).from(faculties).where(eq(faculties.active, true)).orderBy(faculties.name),
    db.select({ id: departments.id, name: departments.name, faculty: faculties.name }).from(departments)
      .innerJoin(faculties, eq(faculties.id, departments.facultyId))
      .where(and(eq(faculties.active, true), eq(departments.active, true)))
      .orderBy(departments.name, faculties.name),
  ]);
  if (!event) notFound();
  const locked = Boolean(event.finalized) || event.status !== "published";
  const preview = !locked && filters.preview === "1"
    ? await previewSelection(actor.userId, id).catch(error => {
      if (error instanceof DomainError) return error.message;
      throw error;
    }) : null;
  const classes = Array.isArray(selection?.rule.classPriorityYears) ? selection.rule.classPriorityYears : [];
  const hasRejectionPriority = Boolean(selection?.rule.previousRejectionPriority);
  const summary = selectionScores(id, selection?.rule.id ?? null);
  const previous = wasRejectedBefore(event.year);
  const classMatches = classes.length ? inArray(applications.classYear, classes) : sql`false`;
  const total = sql<number>`coalesce(${summary.score}, 0)
    + case when ${classMatches} then ${selection?.rule.classBonus ?? 0}::integer else 0 end
    + case when ${previous} and ${hasRejectionPriority} then ${selection?.rule.rejectionBonus ?? 0}::integer else 0 end`.mapWith(Number);
  const matching = and(
    eq(applications.eventId, id),
    category.success ? eq(applications.categoryId, category.data) : undefined,
    year.success ? eq(applications.classYear, year.data) : undefined,
    minGpa.success ? gte(applications.gpa, String(minGpa.data)) : undefined,
    maxGpa.success ? lte(applications.gpa, String(maxGpa.data)) : undefined,
    status.success ? eq(applications.status, status.data) : undefined,
    evidence.success ? eq(verification, evidence.data) : undefined,
    filters.previous === "1" ? previous : undefined,
    filters.unscored === "1" ? isNull(summary.score) : undefined,
    faculty.success ? eq(departments.facultyId, faculty.data) : undefined,
    department.success ? eq(applications.departmentId, department.data) : undefined,
  );
  const [candidates, deliveries, [{ found }]] = await Promise.all([
    db.select({
      discarded: sql<boolean>`exists (select 1 from files f where f.id = ${applications.transcriptId} and f.storage_key like 'discarded/%')`,
      evidence: verification, id: applications.id, name: applications.fullName, email: applications.email, status: applications.status,
      department: departments.name, faculty: faculties.name, category: eventCategories.label, gpa: applications.gpa, extracted: applications.extractedGpa, transcriptId: applications.transcriptId, classYear: applications.classYear,
      average: summary.score, reviews: summary.reviews, total, previousRejection: previous, submittedAt: applications.submittedAt,
    }).from(applications).innerJoin(eventCategories, eq(eventCategories.id, applications.categoryId))
      .leftJoin(summary, eq(summary.applicationId, applications.id))
      .innerJoin(departments, eq(departments.id, applications.departmentId))
      .innerJoin(faculties, eq(faculties.id, departments.facultyId))
      .where(matching)
      .orderBy(desc(inArray(applications.status, ["submitted", "under_review", "waitlisted"])),
        desc(sql`${summary.score} is not null`), desc(total),
        ...(selection?.rule.tieBreak === "gpa" ? [desc(applications.gpa)] : []),
        applications.submittedAt, applications.id).limit(21).offset((page - 1) * 20),
    db.select({ applicationId: invitations.applicationId, status: outboxMessages.state })
      .from(outboxMessages).innerJoin(invitations, eq(invitations.id, outboxMessages.invitationId))
      .where(eq(outboxMessages.eventId, id)).orderBy(desc(outboxMessages.availableAt)).limit(100),
    db.select({ found: count() }).from(applications).leftJoin(summary, eq(summary.applicationId, applications.id))
      .innerJoin(departments, eq(departments.id, applications.departmentId)).where(matching),
  ]);
  const filtered = Object.entries(filters).some(([key, value]) => value && !["preview", "page"].includes(key));
  const own = selection ? await ownScores(id, selection.rule.id, actor.userId, candidates.slice(0, 20).map(row => row.id)) : [];
  const pending = candidates.slice(0, 20).filter(c => ["submitted","under_review","waitlisted"].includes(c.status) && (c.average == null || c.evidence !== "verified"));
  const texts = pending.length ? await db.select({
    id: applicationAnswers.applicationId, key: formFields.key, value: applicationAnswers.value,
  }).from(applicationAnswers).innerJoin(formFields, eq(formFields.id, applicationAnswers.fieldId))
    .where(and(eq(applicationAnswers.eventId, id), inArray(applicationAnswers.applicationId, pending.map(c => c.id)),
      inArray(formFields.key, ["experience", "tools", "motivation"]))) : [];
  const queue = pending.map(c => {
    const answers = reviewText(texts.filter(t => t.id === c.id));
    const unclear = Object.keys(answers).length - localEvidence(answers).length;
    return { ...c, unclear };
  }).sort((a,b) => b.unclear - a.unclear || a.submittedAt.getTime() - b.submittedAt.getTime());
  const pageUrl = (number: number) => {
    const query = new URLSearchParams({ page: String(number) });
    if (category.success) query.set("category", category.data);
    if (faculty.success) query.set("faculty", faculty.data);
    if (department.success) query.set("department", department.data);
    for (const key of ["year", "minGpa", "maxGpa", "status", "evidence", "previous", "unscored"] as const) {
      if (filters[key]) query.set(key, filters[key]);
    }
    return `?${query}#sonuc`;
  };

  return <Shell signedIn>
    <div className="selection-mast">
      <Link href="/hoca" className="world-text-link">← Hoca paneli</Link><p>{event.title}</p><h1 className="page-title">Aday değerlendirme</h1>
      <p>Öğrencilik durumunu incele, ölçütlere göre puanla ve gerekçeli karar ver.</p>
      <Link href={`/panel/etkinlikler/${id}/siralama`} className="button">Yapay zekâ puanı ve sıralı liste ↗</Link>
    </div>
    <div className="grid-cards selection-tools">
      <section className="card"><h2>Seçim kuralları</h2>
        {selection?.criteria.length ? <><p>Yayındaki sürüm · {selection.rule.version}</p>
          <ul className="list">{selection.criteria.map((item) => <li key={item.id}>{item.label} · %{Number(item.weight)}
            <small>{Number(item.minScore)}–{Number(item.maxScore)} puan</small></li>)}</ul></> : <p>Puanlamayı açmak için bir ölçüt seti yayınla.</p>}
        {!locked && <details><summary>Ölçütleri ve öncelikleri güncelle</summary>
          <ActionForm action={publishSelectionRules} label="Yeni ölçüt sürümünü yayınla" confirm="Yeni sürüm ayrı değerlendirmelerle başlayacak. Yayınlansın mı?">
            <input type="hidden" name="eventId" value={id} />
            <label>Öncelikli sınıflar<input name="classes" defaultValue={classes.length ? classes.join(", ") : "2, 3"} /></label>
            <label className="check"><input type="checkbox" name="previousRejection" defaultChecked={selection?.rule.previousRejectionPriority ?? true} /> Önceki yıllarda ret alanlara öncelik ver</label>
            <label>Sınıf bonusu<input type="number" name="classBonus" min="0" max="100" required defaultValue={selection?.rule.classBonus ?? 0} /></label>
            <label>Geçmiş ret bonusu<input type="number" name="rejectionBonus" min="0" max="100" required defaultValue={selection?.rule.rejectionBonus ?? 0} /></label>
            <label>Eşit puanda öncelik<select name="tieBreak" defaultValue={selection?.rule.tieBreak ?? "submitted"}>
              <option value="submitted">Erken başvuru</option><option value="gpa">Yüksek GNO, ardından erken başvuru</option>
            </select></label>
            <SelectionRuleFields initial={selection?.criteria.map((item) => ({
              label: item.label, weight: Number(item.weight), min: Number(item.minScore), max: Number(item.maxScore),
            })) ?? []} />
          </ActionForm>
        </details>}
      </section>
      <section className="card"><h2>Sıralama ve kontenjan</h2>
        <p>Puanlanan adaylar arasında ortalama puana geçerli bonuslar eklenir. Eşit puanda {selection?.rule.tieBreak === "gpa" ? "yüksek GNO, ardından erken başvuru" : "erken başvuru"} önceliklidir. Son karar gerekçeli olarak kaydedilir.</p>
        <a href={`/api/adaylar/${id}`}>Tüm adayları CSV olarak indir</a>
      </section>
    </div>
    <section className="card stack" id="liste">
      <h2>Kategori sıralaması</h2>
      {event.finalized ? <p>Liste {event.finalized.toLocaleString("tr-TR")} tarihinde kesinleşti. Başvuru ve puan değişiklikleri kapalı. Boşalan yerlere aynı kategoriden sıradaki yedek davet edilir.</p>
        : locked ? <p>Yalnızca yayındaki etkinliklerde seçim yapılabilir.</p>
        : !preview ? <>
          <p>Yalnızca elle verilen puanlar sayılır, yapay zekâ puanları sayılmaz. Önizleme tüm kategorileri kapsar. Mevcut davetler ve onaylar kontenjandan düşülür.</p>
          <Link className="button" href="?preview=1#liste">Asil ve yedek listesini önizle</Link>
        </> : typeof preview === "string" ? <p>{preview}</p> : <>
          {preview.groups.map(group => <div key={group.id}>
            <h3>{group.label} · {group.occupied} / {group.capacity} yer dolu</h3>
            <ol className="list">{group.candidates.map(row => <li key={row.id}>
              {row.rank}. {row.name} · {Number(row.total).toFixed(2)} puan · <strong>{row.decision === "accepted" ? "Asil" : "Yedek"}</strong>
            </li>)}</ol>
          </div>)}
          {!preview.count ? <p>Sıralanacak aday yok.</p> : preview.blocked.length ? <div>
            <h3>İnceleme bekleyenler</h3>
            <p>Listeyi kesinleştirmek için eksikleri tamamla veya gerekçeli ret kararı ver.</p>
            <ul className="list">{preview.blocked.map(row => <li key={row.id}>
              {row.name}{!row.verified && " · Belge doğrulanmadı"}{row.total == null && " · Puan eksik"}
            </li>)}</ul>
          </div> : <ActionForm action={confirmSelection} label="Tüm kategorileri kesinleştir"
            confirm="Başvurular kapanacak, puanlar kilitlenecek ve davetler gönderilecek. Devam edilsin mi?">
            <input type="hidden" name="eventId" value={id} />
            <input type="hidden" name="digest" value={preview.digest} />
            <label>Seçim gerekçesi<textarea name="reason" minLength={3} maxLength={1500} required /></label>
            <p>Kesinleştirme başvuruları kapatır, puanları kilitler ve sonuç bildirimlerini sıraya alır. Bu işlem geri alınamaz.</p>
          </ActionForm>}
        </>}
    </section>
    <h2 id="adaylar">Başvurular</h2>
    <section className="card stack" aria-label="Başvuruları filtrele">
      <form className="form candidate-filters" action="#sonuc">
        <label>Kategori<select name="category" defaultValue={category.success ? category.data : ""}>
          <option value="">Tüm kategoriler</option>
          {categories.map((item) => <option key={item.id} value={item.id}>{item.label} · {item.capacity} kişilik kontenjan</option>)}
        </select></label>
        <label>Fakülte<select name="faculty" defaultValue={faculty.success ? faculty.data : ""}>
          <option value="">Tüm fakülteler</option>
          {facultyOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label>Bölüm<select name="department" defaultValue={department.success ? department.data : ""}>
          <option value="">Tüm bölümler</option>
          {departmentOptions.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.faculty}</option>)}
        </select></label>
        <label>Sınıf<input type="number" name="year" min="1" max="20" defaultValue={filters.year} /></label>
        <label>En düşük GNO<input type="number" name="minGpa" min="0" max="4" step="any" defaultValue={filters.minGpa} /></label>
        <label>En yüksek GNO<input type="number" name="maxGpa" min="0" max="4" step="any" defaultValue={filters.maxGpa} /></label>
        <label>Başvuru durumu<select name="status" defaultValue={filters.status}>
          <option value="">Tümü</option><option value="submitted">Gönderildi</option><option value="under_review">İncelemede</option>
          <option value="accepted">Kabul edildi</option><option value="rejected">Reddedildi</option>
          <option value="waitlisted">Yedek</option><option value="withdrawn">Geri çekildi</option>
        </select></label>
        <label>Öğrencilik belgesi<select name="evidence" defaultValue={filters.evidence}>
          <option value="">Tümü</option><option value="pending">İncelenmedi</option><option value="verified">Doğrulandı</option>
          <option value="additional_evidence">Ek belge istendi</option><option value="rejected">Reddedildi</option>
        </select></label>
        <label className="check"><input type="checkbox" name="previous" value="1" defaultChecked={filters.previous === "1"} />Geçmişte ret alanlar</label>
        <label className="check"><input type="checkbox" name="unscored" value="1" defaultChecked={filters.unscored === "1"} />Henüz puanlanmamış olanlar</label>
        <div className="candidate-filter-actions">
          <button className="button">Filtrele</button>
        </div>
      </form>
    </section>
    <p className="candidate-count" id="sonuc" role="status"><strong>{found} aday</strong> {filtered ? "bulundu" : "listeleniyor"}{found > 20 && ` · Sayfa ${page} / ${Math.ceil(found / 20)}`}
      {filtered && <> · <Link className="underline" href="?#adaylar">Filtreleri temizle</Link></>}</p>
    {!!queue.length && !locked && <details className="card stack">
      <summary>Ön inceleme sırası · {queue.length} aday</summary>
      <p>Bu sayfada önce modelin sınıflandıramadığı yanıtları olan başvurular, eşitlikte erken gelenler görünür. Bu sıra kabul puanını etkilemez.</p>
      <ul className="list">{queue.map(c => <li key={c.id}><a className="underline" href={"#aday-" + c.id}>{c.name} ↘</a>
        <small>{c.unclear > 0 && c.unclear + " yanıtı incele · "}{c.evidence !== "verified" && "Belge bekliyor · "}{c.average == null ? "Puan bekliyor" : "Puanlandı"}</small></li>)}</ul>
    </details>}
    {!candidates.length && <p>{filtered ? "Bu filtreye uyan başvuru yok." : "Başvuru bulunamadı."}</p>}
    <div className="stack selection-candidates">
      {candidates.slice(0, 20).map((candidate) => <article id={"aday-" + candidate.id} className="card" key={candidate.transcriptId}>
        <div className="selection-candidate-head"><h2>{candidate.name}</h2>
          {candidate.average != null && <strong>Toplam {candidate.total.toFixed(1)} · Ölçüt ortalaması {candidate.average.toFixed(1)} / 100 · {candidate.reviews} değerlendirme</strong>}
        </div>
        {(classes.includes(candidate.classYear) || (hasRejectionPriority && candidate.previousRejection)) && <p className="selection-priority">
          {classes.includes(candidate.classYear) && <span>Sınıf +{selection?.rule.classBonus}</span>}
          {hasRejectionPriority && candidate.previousRejection && <span>Geçmiş ret +{selection?.rule.rejectionBonus}</span>}
        </p>}
        <p>{candidate.department} · {candidate.faculty}</p>
        <p>{candidate.email.endsWith("@students.gamejam.example.test") ? "Adres gizli" : candidate.email} · {candidate.category} · Sınıf {candidate.classYear} · GANO {candidate.gpa === null ? "İnceleme bekliyor" : Number(candidate.gpa).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</p>
        <p>PDF okuması · {candidate.extracted === null ? "Otomatik değer yok. Belgeden kontrol et." : Number(candidate.extracted).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</p>
        <p>Karar · {({submitted:"Başvuru alındı", under_review:"İnceleniyor", accepted:"Asil", waitlisted:"Yedek", rejected:"Reddedildi"} as Record<string,string>)[candidate.status] ?? candidate.status}</p>
        <p>Belge · {candidate.evidence === "verified" ? "Doğrulandı" : candidate.evidence === "additional_evidence" ? "Ek belge istendi" : "İnceleme bekliyor"} · {candidate.average == null ? "Puan bekliyor" : "Puanlandı"}{deliveries.find(({ applicationId }) => applicationId === candidate.id) &&
          ` · Davet e-postası: ${deliveries.find(({ applicationId }) => applicationId === candidate.id)?.status}`}</p>
        <CandidateAnswers applicationId={candidate.id} eventId={id} />
        {candidate.discarded ? <p>PDF saklanmadı. Öğrencilik onayı için asıl belgeyi ayrıca incele.</p>
          : <Link className="underline" href={`/api/transkript/${candidate.id}`}>Transkripti indir</Link>}
        {!locked && ["submitted", "under_review", "waitlisted"].includes(candidate.status) && <div className="grid-cards">
          <ActionForm action={reviewEvidence} label="Öğrencilik incelemesini kaydet">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="applicationId" value={candidate.id} />
            <input type="hidden" name="transcriptId" value={candidate.transcriptId} />
            <label>Belgedeki GANO · Onay için gerekli
              <input name="confirmedGpa" inputMode="decimal" maxLength={6} placeholder="0,00 – 4,00"
                defaultValue={candidate.gpa === null ? "" : String(Number(candidate.gpa)).replace(".", ",")} />
            </label>
            <label>Belge kararı<select name="decision" required defaultValue=""><option value="" disabled>Belge kararı seç</option><option value="verified">Öğrencilik doğrulandı</option><option value="additional_evidence">Ek belge gerekli</option></select></label>
            <label>Gerekçe<textarea name="reason" minLength={3} maxLength={1500} required /></label>
          </ActionForm>
          {selection && selection.criteria.length > 0 && <ActionForm action={scoreApplicant} label="Puanımı kaydet">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="applicationId" value={candidate.id} />
            <input type="hidden" name="ruleId" value={selection.rule.id} />
            {selection.criteria.map((item) => <label key={item.id}>{item.label} · %{Number(item.weight)}
              <input type="number" step=".01" min={Number(item.minScore)} max={Number(item.maxScore)} name={`score.${item.id}`}
                defaultValue={own.find((row) => row.applicationId === candidate.id && row.criterionId === item.id)?.score ?? undefined} required />
            </label>)}
            <label>Özel notun<textarea name="note" maxLength={2000} defaultValue={own.find((row) => row.applicationId === candidate.id)?.note ?? ""} /></label>
          </ActionForm>}
          <ActionForm action={decide} label="Seçim kararını kaydet" confirm="Başvuru kararı kaydedilsin mi?">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="applicationId" value={candidate.id} />
            <label>Seçim kararı<select name="decision" required defaultValue=""><option value="" disabled>Karar seç</option><option value="accepted">Asil</option><option value="waitlisted">Yedek</option><option value="rejected">Ret</option></select></label>
            <label>Gerekçe<textarea name="reason" minLength={3} maxLength={1500} required /></label>
          </ActionForm>
        </div>}
      </article>)}
    </div>
    <nav className="selection-pages" aria-label="Başvuru sayfaları">
      {page > 1 && <Link className="button button-secondary" href={pageUrl(page - 1)}>Önceki sayfa</Link>}
      {candidates.length > 20 && <Link className="button button-secondary" href={pageUrl(page + 1)}>Sonraki sayfa</Link>}
    </nav>
  </Shell>;
}

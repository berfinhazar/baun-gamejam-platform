import { and, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "../../../../../components/action-form";
import { SelectionRuleFields } from "../../../../../components/selection-rule-fields";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { applications, departments, eventCategories, events, faculties, invitations, outboxMessages } from "../../../../../db/schema";
import { currentSelection, selectionScores, wasRejectedBefore } from "../../../../../modules/admissions/ranking";
import { publishSelectionRules, scoreApplicant } from "../../../../../modules/admissions/selection";
import { decide, reviewEvidence } from "../../../../../modules/admissions/actions";
import { getActor } from "../../../../../modules/identity/access";
import { canAccess } from "../../../../../modules/identity/policy";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ category?: string; faculty?: string; department?: string; page?: string }> };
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
  const parsedPage = z.coerce.number().int().min(1).max(500).safeParse(filters.page ?? "1");
  const page = parsedPage.success ? parsedPage.data : 1;
  const [[event], selection, categories, facultyOptions, departmentOptions] = await Promise.all([
    db.select({ title: events.title, year: events.year }).from(events).where(eq(events.id, id)),
    currentSelection(id),
    db.select({ id: eventCategories.id, label: eventCategories.label, capacity: eventCategories.capacity })
      .from(eventCategories).where(eq(eventCategories.eventId, id)).orderBy(eventCategories.label),
    db.select({ id: faculties.id, name: faculties.name }).from(faculties).orderBy(faculties.name),
    db.select({ id: departments.id, name: departments.name }).from(departments).orderBy(departments.name),
  ]);
  if (!event) notFound();
  const [candidates, deliveries, scoring] = await Promise.all([
    db.select({
      id: applications.id, name: applications.fullName, email: applications.email, status: applications.status,
      category: eventCategories.label, gpa: applications.gpa, classYear: applications.classYear,
      previousRejection: wasRejectedBefore(event.year), submittedAt: applications.submittedAt,
    }).from(applications).innerJoin(eventCategories, eq(eventCategories.id, applications.categoryId))
      .innerJoin(departments, eq(departments.id, applications.departmentId))
      .where(and(
        eq(applications.eventId, id),
        category.success ? eq(applications.categoryId, category.data) : undefined,
        faculty.success ? eq(departments.facultyId, faculty.data) : undefined,
        department.success ? eq(applications.departmentId, department.data) : undefined,
      ))
      .orderBy(applications.submittedAt, applications.id).limit(1001),
    db.select({ applicationId: invitations.applicationId, status: outboxMessages.state })
      .from(outboxMessages).innerJoin(invitations, eq(invitations.id, outboxMessages.invitationId))
      .where(eq(outboxMessages.eventId, id)).orderBy(desc(outboxMessages.availableAt)).limit(100),
    selection ? selectionScores(id, selection.rule.id, actor.userId) : { summary: [], own: [] },
  ]);
  const scores = new Map(scoring.summary.map((row) => [row.applicationId, row]));
  const classes = Array.isArray(selection?.rule.classPriorityYears) ? selection.rule.classPriorityYears : [];
  const hasRejectionPriority = Boolean(selection?.rule.previousRejectionPriority);
  const totalScore = (candidate: (typeof candidates)[number]) =>
    (scores.get(candidate.id)?.score ?? 0)
    + (classes.includes(candidate.classYear) ? selection?.rule.classBonus ?? 0 : 0)
    + (hasRejectionPriority && candidate.previousRejection ? selection?.rule.rejectionBonus ?? 0 : 0);
  const eligibility = (status: string) => ["submitted", "under_review", "waitlisted"].includes(status);
  const displayCandidates = candidates.slice(0, 1000).sort((left, right) =>
    Number(eligibility(right.status)) - Number(eligibility(left.status))
    || Number(scores.has(right.id)) - Number(scores.has(left.id))
    || totalScore(right) - totalScore(left)
    || (selection?.rule.tieBreak === "gpa" ? Number(right.gpa) - Number(left.gpa) : 0)
    || left.submittedAt.getTime() - right.submittedAt.getTime() || left.id.localeCompare(right.id));
  const pageUrl = (number: number) => {
    const query = new URLSearchParams({ page: String(number) });
    if (category.success) query.set("category", category.data);
    if (faculty.success) query.set("faculty", faculty.data);
    if (department.success) query.set("department", department.data);
    return `?${query}`;
  };

  return <Shell signedIn>
    <div className="selection-mast">
      <p>{event.title}</p><h1 className="page-title">Aday değerlendirme</h1>
      <p>Öğrencilik durumunu incele, ölçütlere göre puanla ve gerekçeli karar ver.</p>
    </div>
    <div className="grid-cards selection-tools">
      <section className="card"><h2>Seçim kuralları</h2>
        {selection?.criteria.length ? <><p>Yayındaki sürüm · {selection.rule.version}</p>
          <ul className="list">{selection.criteria.map((item) => <li key={item.id}>{item.label} · %{Number(item.weight)}
            <small>{Number(item.minScore)}–{Number(item.maxScore)} puan</small></li>)}</ul></> : <p>Puanlamayı açmak için bir ölçüt seti yayınla.</p>}
        <details><summary>Ölçütleri ve öncelikleri güncelle</summary>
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
        </details>
      </section>
      <section className="card"><h2>Sıralama ve kontenjan</h2>
        <p>Puanlanan adaylar arasında ortalama puana geçerli bonuslar eklenir. Eşit puanda {selection?.rule.tieBreak === "gpa" ? "yüksek GNO, ardından erken başvuru" : "erken başvuru"} önceliklidir. Son karar gerekçeli olarak kaydedilir.</p>
        <form className="form"><label>Kategori<select name="category" defaultValue={category.success ? category.data : ""}>
          <option value="">Tüm kategoriler</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.label} · {item.capacity} kişilik kontenjan</option>)}
        </select></label>
          <label>Fakülte<select name="faculty" defaultValue={faculty.success ? faculty.data : ""}>
            <option value="">Tüm fakülteler</option>
            {facultyOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label>Bölüm<select name="department" defaultValue={department.success ? department.data : ""}>
            <option value="">Tüm bölümler</option>
            {departmentOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <button className="button button-secondary">Filtrele</button>
        </form>
      </section>
    </div>
    {!candidates.length && <p>Başvuru bulunamadı.</p>}
    {candidates.length > 1000 && <p>Sıralama ilk 1.000 kaydı kapsıyor. Daha dar bir kategori seç.</p>}
    <div className="stack selection-candidates">
      {displayCandidates.slice((page - 1) * 20, page * 20).map((candidate) => <article className="card" key={candidate.id}>
        <div className="selection-candidate-head"><h2>{candidate.name}</h2>
          {scores.has(candidate.id) && <strong>Toplam {totalScore(candidate).toFixed(1)} · Ölçüt ortalaması {scores.get(candidate.id)!.score.toFixed(1)} / 100 · {scores.get(candidate.id)!.reviews} değerlendirme</strong>}
        </div>
        {(classes.includes(candidate.classYear) || (hasRejectionPriority && candidate.previousRejection)) && <p className="selection-priority">
          {classes.includes(candidate.classYear) && <span>Sınıf +{selection?.rule.classBonus}</span>}
          {hasRejectionPriority && candidate.previousRejection && <span>Geçmiş ret +{selection?.rule.rejectionBonus}</span>}
        </p>}
        <p>{candidate.email} · {candidate.category} · Sınıf {candidate.classYear} · GNO {candidate.gpa}</p>
        <p>Durum · {candidate.status}{deliveries.find(({ applicationId }) => applicationId === candidate.id) &&
          ` · Davet e-postası: ${deliveries.find(({ applicationId }) => applicationId === candidate.id)?.status}`}</p>
        <Link className="underline" href={`/api/transkript/${candidate.id}`}>Transkripti indir</Link>
        {["submitted", "under_review", "waitlisted"].includes(candidate.status) && <div className="grid-cards">
          <ActionForm action={reviewEvidence} label="Öğrencilik incelemesini kaydet">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="applicationId" value={candidate.id} />
            <label>Belge kararı<select name="decision"><option value="verified">Öğrencilik doğrulandı</option><option value="additional_evidence">Ek belge gerekli</option></select></label>
            <label>Gerekçe<textarea name="reason" minLength={3} maxLength={1500} required /></label>
          </ActionForm>
          {selection && selection.criteria.length > 0 && <ActionForm action={scoreApplicant} label="Puanımı kaydet">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="applicationId" value={candidate.id} />
            <input type="hidden" name="ruleId" value={selection.rule.id} />
            {selection.criteria.map((item) => <label key={item.id}>{item.label} · %{Number(item.weight)}
              <input type="number" step=".01" min={Number(item.minScore)} max={Number(item.maxScore)} name={`score.${item.id}`}
                defaultValue={scoring.own.find((row) => row.applicationId === candidate.id && row.criterionId === item.id)?.score ?? undefined} required />
            </label>)}
            <label>Özel notun<textarea name="note" maxLength={2000} defaultValue={scoring.own.find((row) => row.applicationId === candidate.id)?.note ?? ""} /></label>
          </ActionForm>}
          <ActionForm action={decide} label="Seçim kararını kaydet" confirm="Başvuru kararı kaydedilsin mi?">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="applicationId" value={candidate.id} />
            <label>Seçim kararı<select name="decision"><option value="accepted">Asil</option><option value="waitlisted">Yedek</option><option value="rejected">Ret</option></select></label>
            <label>Gerekçe<textarea name="reason" minLength={3} maxLength={1500} required /></label>
          </ActionForm>
        </div>}
      </article>)}
    </div>
    <nav className="selection-pages" aria-label="Başvuru sayfaları">
      {page > 1 && <Link className="button button-secondary" href={pageUrl(page - 1)}>Önceki sayfa</Link>}
      {displayCandidates.length > page * 20 && <Link className="button button-secondary" href={pageUrl(page + 1)}>Sonraki sayfa</Link>}
    </nav>
  </Shell>;
}

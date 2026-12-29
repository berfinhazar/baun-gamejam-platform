import { eq, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import { events } from "../../db/schema";
import { canAccess, type Principal } from "../identity/policy";

export const sections = {
  applications: "Başvurular",
  education: "Eğitim ve devam",
  payments: "Eğitmen hakedişleri",
  delivery: "Takım teslimleri",
  jury: "Jüri ilerlemesi",
  results: "Yarışma sonuçları",
  budget: "Bütçe",
  years: "Yıllara göre başvurular",
};

type Row = { section: keyof typeof sections; metric: string; label: string; value: string };

export function filterReport(rows: Row[], section: unknown, search: unknown) {
  const group = typeof section === "string" && Object.hasOwn(sections, section) ? section : "";
  const query = typeof search === "string" ? search.trim().slice(0, 100) : "";
  const filtered = rows.filter(row => (!group || row.section === group) &&
    [sections[row.section], row.metric, row.label].some(text => text.toLocaleLowerCase("tr").includes(query.toLocaleLowerCase("tr"))));
  return { group, query, rows: filtered };
}

// Keep every aggregation in one PostgreSQL snapshot. Only events with a current
// organizer assignment are included in the cross-year comparison.
export function reportQuery(id: string, organizerId: string) {
  return sql`
    with candidates as (
      select c.label as category, d.name as department, f.name as faculty, a.class_year,
        case a.status when 'submitted' then 'Gönderildi' when 'under_review' then 'İncelemede'
          when 'accepted' then 'Kabul' when 'rejected' then 'Ret'
          when 'withdrawn' then 'Geri çekildi' else 'Yedek' end as decision,
        case when exists (
          select 1 from applications prev join events pe on pe.id = prev.event_id
          where prev.student_id = a.student_id and pe.year < e.year
        ) then 'Tekrar başvuru' else 'İlk yıl' end as history
      from applications a join events e on e.id = a.event_id
        join event_categories c on c.id = a.category_id
        join departments d on d.id = a.department_id join faculties f on f.id = d.faculty_id
      where a.event_id = ${id}
    ), latest_payment as (
      select distinct on (assignment_id) * from payouts
      where event_id = ${id} order by assignment_id, version desc
    ), annual as (
      select e.year, count(a.id) as total, count(a.id) filter (where a.status='accepted') as accepted,
        count(a.id) filter (where a.status='rejected') as rejected
      from events e join event_roles r on r.event_id = e.id left join applications a on a.event_id = e.id
      where r.role = 'organizer' and r.user_id = ${organizerId} and r.revoked_at is null
      group by e.year
    ), report(section, metric, label, value) as (
      select 'applications', 'Başvuru', 'Toplam', count(*)::text from candidates
      union all
      select 'applications', dim.kind, dim.name, count(*)::text from candidates
        cross join lateral (values ('Durum', decision), ('Kategori', category),
          ('Kategori ve durum', category || ' · ' || decision), ('Fakülte', faculty),
          ('Bölüm', faculty || ' · ' || department), ('Sınıf', class_year::text || '. sınıf'),
          ('Başvuru geçmişi', history)) dim(kind, name)
        group by dim.kind, dim.name
      union all
      select 'education', 'Yoklama', case status when 'present' then 'Katıldı' when 'late' then 'Geç geldi'
        when 'excused' then 'Mazeretli' else 'Katılmadı' end, count(*)::text
        from attendance where event_id = ${id} group by status
      union all
      select 'education', 'Oturum', 'Toplam', count(*)::text from training_sessions where event_id = ${id}
      union all
      select 'education', 'Eğitim saati', 'Planlanan', round(coalesce(sum(planned_minutes),0)/60.0,2)::text
        from training_sessions where event_id = ${id}
      union all
      select 'education', 'Eğitim saati', 'Gerçekleşen', round(coalesce(sum(actual_minutes),0)/60.0,2)::text
        from training_sessions where event_id = ${id}
      union all
      select 'payments', u.name || ' · ' || (case a.role when 'assistant' then 'Yardımcı' else 'Eğitmen' end),
        (case p.status when 'paid' then 'Ödendi' when 'approved' then 'Onaylandı' else 'Bekliyor' end)
          || ' · ' || sum(p.approved_minutes) || ' dk · ' || p.currency,
        round(sum(p.amount_minor) / 100.0, 2)::text from latest_payment p
        join training_assignments a on a.id = p.assignment_id join users u on u.id = a.instructor_id
        group by u.id, u.name, a.role, p.status, p.currency
      union all
      select 'delivery', 'Takım sürümleri', t.name, count(s.id)::text from teams t
        join team_generations tg on tg.id = t.generation_id and tg.state = 'published'
        left join games g on g.team_id = t.id left join submissions s on s.game_id = g.id
        where t.event_id = ${id} group by t.id, t.name
      union all
      select 'delivery', 'Toplam', 'Oyun', count(distinct game_id)::text from submissions where event_id = ${id}
      union all
      select 'delivery', 'Toplam', 'Sürüm', count(*)::text from submissions where event_id = ${id}
      union all
      select 'jury', 'Değerlendirme', case when r.finalized_at is not null then 'Tamamlandı'
        when r.id is null then 'Başlanmadı' else 'Taslak' end, count(*)::text
        from jury_assignments a left join jury_reviews r on r.assignment_id = a.id
        where a.event_id = ${id} group by 3
      union all
      select 'results', c.name || ' · Puan', r.rank || '. ' || g.title, r.total_score::text
        from award_results r join award_categories c on c.id = r.award_id join games g on g.id = r.game_id
        where r.event_id = ${id}
      union all
      select 'budget', 'Planlanan', currency, round(planned_minor / 100.0, 2)::text from budgets where event_id = ${id}
      union all
      select 'budget', case c.direction when 'expense' then 'Gider' else 'Gelir' end,
        b.currency, round(sum(be.amount_minor) / 100.0, 2)::text from budget_entries be
        join budget_categories c on c.id = be.category_id join budgets b on b.id = c.budget_id
        where be.event_id = ${id} group by c.direction, b.currency
      union all
      select 'years', x.metric, year::text, x.amount::text from annual
        cross join lateral (values ('Başvuru', total), ('Kabul', accepted), ('Ret', rejected)) x(metric, amount)
    )
    select * from report order by section, metric, label
  `;
}

export async function eventReport(actor: Principal, id: string, section: unknown, search: unknown) {
  if (!canAccess(actor, { kind: "event", eventId: id })) return null;
  const db = getDb();
  const [event] = await db.select({ title: events.title, year: events.year }).from(events).where(eq(events.id, id));
  if (!event) return null;
  const { rows } = await db.execute<Row>(reportQuery(id, actor.userId));
  return { event, ...filterReport(rows, section, search) };
}

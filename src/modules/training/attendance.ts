import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

export type AttendanceRow = {
  id: string; name: string; email: string; total: number; attended: number; late: number; excused: number; absent: number;
  threshold: number | null; last_session: string | null;
};

/**
 * Biten oturumlar üzerinden katılımcıların devamı. "Katıldı" ve "Geç katıldı" devama sayılır,
 * kaydı olmayan oturum mazeretsiz devamsızlıktır.
 */
export async function attendanceSummary<TResult extends PgQueryResultHKT>(db: PgDatabase<TResult>, eventId: string, now = new Date()) {
  const result = await db.execute(sql`
    with finished as (
      select id, ends_at from training_sessions where event_id = ${eventId} and ends_at <= ${now.toISOString()}::timestamptz
    ), rule as (
      select attendance_threshold as threshold from event_rule_versions
      where event_id = ${eventId} and published_at <= ${now.toISOString()}::timestamptz order by version desc limit 1
    )
    select u.id, u.name, u.email, count(f.id)::int as total,
      (count(a.id) filter (where a.status in ('present', 'late')))::int as attended,
      (count(a.id) filter (where a.status = 'late'))::int as late,
      (count(a.id) filter (where a.status = 'excused'))::int as excused,
      (count(f.id) filter (where a.id is null or a.status = 'absent'))::int as absent,
      (select threshold::float8 from rule) as threshold,
      (select id from finished order by ends_at desc, id limit 1) as last_session
    from event_roles r join users u on u.id = r.user_id and u.active
      left join finished f on true
      left join attendance a on a.session_id = f.id and a.user_id = u.id
    where r.event_id = ${eventId} and r.role = 'participant' and r.revoked_at is null
    group by u.id, u.name, u.email order by u.name, u.id
  `);
  return (result as unknown as { rows: AttendanceRow[] }).rows;
}

export function attendanceRatio({ total, attended }: Pick<AttendanceRow, "total" | "attended">) {
  return total ? Math.round(attended * 1000 / total) / 10 : null;
}

export function belowThreshold(row: AttendanceRow) {
  return row.total > 0 && row.threshold !== null && row.attended * 100 / row.total < row.threshold;
}

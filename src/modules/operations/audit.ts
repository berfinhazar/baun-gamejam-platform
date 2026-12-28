import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "../../db/client";
import { auditEntries, events, users } from "../../db/schema";

const pageSize = 50;

/** Kayıtlar yalnızca eklenir; uygulamada değiştiren veya silen bir işlem yoktur. */
export async function auditTrail({ eventId, query = "", page = 1 }: { eventId?: string; query?: string; page?: number }) {
  const term = `%${query.trim().slice(0, 80).replace(/[\\%_]/g, "\\$&")}%`;
  const conditions: (SQL | undefined)[] = [eventId ? eq(auditEntries.eventId, eventId) : undefined,
    query.trim() ? or(ilike(auditEntries.action, term), ilike(users.name, term), ilike(auditEntries.reason, term)) : undefined];
  const rows = await getDb().select({ id: auditEntries.id, action: auditEntries.action, resourceType: auditEntries.resourceType, reason: auditEntries.reason,
    at: auditEntries.createdAt, actor: sql<string>`coalesce(${users.name}, 'Otomatik iş')`, event: events.title }).from(auditEntries)
    .leftJoin(users, eq(users.id, auditEntries.actorId)).leftJoin(events, eq(events.id, auditEntries.eventId))
    .where(and(...conditions)).orderBy(desc(auditEntries.createdAt), desc(auditEntries.id)).limit(pageSize + 1).offset((page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), more: rows.length > pageSize };
}

const names: Record<string, string> = {
  "role.grant": "Rol verildi", "role.revoke": "Rol kaldırıldı", "event.publish": "Etkinlik yayımlandı", "event.save-draft": "Taslak kaydedildi", "event.archive": "Etkinlik arşivlendi",
  "event.copy": "Etkinlik kopyalandı", "event.content": "Sayfa içeriği değişti", "training.create": "Eğitim eklendi", "training.update": "Eğitim değişti", "training.assign": "Eğitmen atandı",
  "training.rate": "Ücret tarifesi eklendi", "training.actual-duration": "Eğitim süresi düzeltildi", "payout.approve": "Hakediş onaylandı", "payout.correct": "Hakediş düzeltildi", "payout.pay": "Hakediş ödendi",
  "attendance.open": "Yoklama açıldı", "attendance.correct": "Yoklama düzeltildi", "team.preview": "Takım ön izlemesi", "team.publish": "Takımlar yayımlandı", "team.move": "Takım değişikliği", "team.join": "Takıma ekleme",
  "team.leave": "Takımdan çıkarma", "certificate.issue": "Belge verildi", "certificate.revoke": "Belge iptal edildi", "jam.save": "Yarışma ayarlandı", "jam.extend": "Teslim süresi uzatıldı", "budget.entry": "Bütçe kaydı",
  "budget.save": "Bütçe değişti", "sponsor.save": "Sponsor kaydı", "retention.configure": "Saklama süresi değişti", "message.announce": "Duyuru hazırlandı", "message.template": "Şablon değişti",
};

export const actionName = (action: string) => names[action] ?? action;

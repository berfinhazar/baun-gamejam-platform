import { and, desc, eq } from "drizzle-orm";
import { emailTemplates, outboxMessages } from "../../db/schema";
import { seal } from "../delivery/secrets";
import type { Transaction } from "./service";

/** Yönetim panelinden değiştirilebilen iletiler ve kullanabilecekleri alanlar. */
export const templates = {
  "announcement": { label: "Duyuru", subject: "{{etkinlik}}: {{baslik}}", body: "{{icerik}}", fields: ["etkinlik", "baslik", "icerik"] },
  "reminder.application": { label: "Başvuru hatırlatması", subject: "{{etkinlik}} başvurusu kapanıyor", body: "Başvurunu {{tarih}} tarihine kadar güncelleyebilirsin.", fields: ["etkinlik", "tarih"] },
  "reminder.invitation": { label: "Katılım onayı hatırlatması", subject: "{{etkinlik}} davetini yanıtla", body: "Katılım davetinin süresi {{tarih}} tarihinde doluyor. Yanıtlamak için: {{baglanti}}", fields: ["etkinlik", "tarih", "baglanti"] },
  "reminder.training": { label: "Eğitim hatırlatması", subject: "Yaklaşan eğitim: {{baslik}}", body: "{{baslik}} eğitimi {{tarih}} tarihinde başlıyor. Yer: {{konum}}", fields: ["etkinlik", "baslik", "tarih", "konum"] },
  "reminder.submission": { label: "Oyun teslimi hatırlatması", subject: "{{etkinlik}} için teslim süresi doluyor", body: "Oyununu {{tarih}} tarihine kadar teslim et.", fields: ["etkinlik", "tarih"] },
  "reminder.jury": { label: "Jüri hatırlatması", subject: "{{etkinlik}} değerlendirmelerin bekliyor", body: "{{baslik}} kategorisinde kesinleştirmediğin değerlendirme var. Sonuçlar {{tarih}} tarihinde açıklanacak.", fields: ["etkinlik", "baslik", "tarih"] },
  "training.changed": { label: "Eğitim programı değişikliği", subject: "Eğitim güncellendi: {{baslik}}", body: "{{baslik}} eğitiminin yeni zamanı {{tarih}}, yeri {{konum}}.", fields: ["etkinlik", "baslik", "tarih", "konum"] },
  "attendance.warning": { label: "Devamsızlık uyarısı", subject: "{{etkinlik}} devam durumun", body: "Devam oranın %{{oran}}. Etkinlik koşulu %{{esik}}. Eksik yoklama olduğunu düşünüyorsan organizatöre yaz.", fields: ["etkinlik", "oran", "esik"] },
} as const;

export const reminderKinds = {
  application: "Başvuru kapanışı", invitation: "Katılım onayı süresi", training: "Eğitim başlangıcı", submission: "Oyun teslimi", jury: "Jüri değerlendirmesi",
} as const;

export type TemplateKey = keyof typeof templates;

export function isTemplateKey(value: unknown): value is TemplateKey {
  return typeof value === "string" && Object.hasOwn(templates, value);
}

export function fill(text: string, values: Record<string, string>) {
  return text.replace(/\{\{([a-z]+)\}\}/g, (match, key: string) => Object.hasOwn(values, key) ? values[key] : match);
}

export async function renderTemplate(tx: Transaction, eventId: string, key: TemplateKey, values: Record<string, string>) {
  const [custom] = await tx.select().from(emailTemplates).where(and(eq(emailTemplates.eventId, eventId),
    eq(emailTemplates.key, key), eq(emailTemplates.active, true))).orderBy(desc(emailTemplates.version)).limit(1);
  const source = custom ?? templates[key];
  return { templateId: custom?.id ?? null, subject: fill(source.subject, values).replace(/[\r\n]+/g, " ").slice(0, 300), body: fill(source.body, values) };
}

/** Aynı dedupeKey ikinci kez yazılmaz. Dönüş değeri iletinin yeni olup olmadığını söyler. */
export async function queueMail(tx: Transaction, { eventId, recipient, kind, dedupeKey, message }: {
  eventId: string; recipient: string; kind: string; dedupeKey: string; message: Awaited<ReturnType<typeof renderTemplate>>;
}) {
  const [row] = await tx.insert(outboxMessages).values({ eventId, recipient, kind, dedupeKey, state: "pending", templateId: message.templateId,
    payload: { subject: message.subject, ciphertext: seal(message.body, "outbox") } }).onConflictDoNothing().returning({ id: outboxMessages.id });
  return Boolean(row);
}

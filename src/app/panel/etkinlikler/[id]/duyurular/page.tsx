import { and, asc, count, desc, eq } from "drizzle-orm";
import { ActionForm } from "../../../../../components/action-form";
import { DateField } from "../../../../../components/date-field";
import { EventNav } from "../../../../../components/event-nav";
import { ScopeFields } from "../../../../../components/scope-fields";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { announcementRoles, announcements, emailTemplates, outboxMessages, reminderRules } from "../../../../../db/schema";
import { organizerPage } from "../../../../../modules/events/guard";
import { communicate } from "../../../../../modules/notifications/actions";
import { reminderKinds, templates, type TemplateKey } from "../../../../../modules/notifications/templates";

const roleNames = { participant: "Katılımcılar", applicant: "Başvuru sahipleri", instructor: "Eğitmenler", assistant: "Yardımcı eğitmenler", juror: "Jüri", organizer: "Organizatörler" };
const outbox = { pending: "Sırada", processing: "Gönderiliyor", sent: "Gönderildi", failed: "Başarısız" };

export default async function AnnouncementsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id, event } = await organizerPage(params);
  const db = getDb();
  const [rows, targets, rules, custom, queue] = await Promise.all([
    db.select().from(announcements).where(eq(announcements.eventId, id)).orderBy(desc(announcements.publishAt)).limit(50),
    db.select().from(announcementRoles).where(eq(announcementRoles.eventId, id)),
    db.select().from(reminderRules).where(eq(reminderRules.eventId, id)).orderBy(asc(reminderRules.triggerKind), desc(reminderRules.minutesBefore)),
    db.select().from(emailTemplates).where(and(eq(emailTemplates.eventId, id), eq(emailTemplates.active, true))),
    db.select({ state: outboxMessages.state, total: count() }).from(outboxMessages).where(eq(outboxMessages.eventId, id)).groupBy(outboxMessages.state),
  ]);
  const now = new Date();
  const time = (date: Date) => date.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "medium", timeStyle: "short" });
  const scope = (operation: string) => <ScopeFields eventId={id} operation={operation} />;
  return <Shell signedIn><h1 className="page-title">Duyurular ve iletiler</h1><EventNav id={id} current="/duyurular" />
    <div className="grid-cards">
      <section className="card"><h2>Yeni duyuru</h2><ActionForm action={communicate} label="Duyuruyu kaydet">{scope("announce")}
        <label>Başlık<input name="title" maxLength={180} required /></label><label>İçerik<textarea name="body" maxLength={6000} required /></label>
        <DateField name="publishAt" label="Yayın zamanı" value={now} timeZone={event.timezone} />
        <fieldset className="rows-editor"><legend>Panel bildirimi alacaklar</legend>{Object.entries(roleNames).map(([role, label]) =>
          <label className="check" key={role}><input type="checkbox" name="roles" value={role} defaultChecked={role === "participant"} /> {label}</label>)}</fieldset>
        <label className="check"><input type="checkbox" name="emailEnabled" /> Aynı kişilere e-posta da gönder</label>
        <label className="check"><input type="checkbox" name="public" /> Etkinlik sayfasında herkese göster</label>
      </ActionForm></section>
      <section className="card"><h2>Otomatik hatırlatmalar</h2>
        <ActionForm action={communicate} label="Hatırlatma ekle">{scope("reminder")}
          <label>Konu<select name="kind">{Object.entries(reminderKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label>Kaç saat önce<input name="hoursBefore" type="number" min={1} max={720} defaultValue={24} required /></label></ActionForm>
        <ul className="list">{rules.map((rule) => <li key={rule.id}>{reminderKinds[rule.triggerKind as keyof typeof reminderKinds]} · {rule.minutesBefore / 60} saat önce<small>{rule.enabled ? "Açık" : "Kapalı"}</small>
          <ActionForm action={communicate} label={rule.enabled ? "Kapat" : "Aç"}>{scope("reminder-toggle")}<ScopeFields ruleId={rule.id} enabled={String(!rule.enabled)} /></ActionForm></li>)}</ul>
        {!rules.length && <p className="muted">Hatırlatma tanımlanmadı.</p>}
      </section>
      <section className="card"><h2>E-posta kuyruğu</h2>{queue.length ? <dl className="figures">{queue.map((row) => <div key={row.state}><dt>{outbox[row.state]}</dt><dd>{row.total}</dd></div>)}</dl> : <p className="muted">Kuyrukta ileti yok.</p>}
        <p className="muted">Başarısız gönderim en çok 6 kez yeniden denenir. Kabul kararı gönderim hatasından etkilenmez.</p></section>
    </div>
    <section className="card"><h2>Duyurular</h2>{!rows.length && <p className="muted">Henüz duyuru yok.</p>}<ul className="list">{rows.map((row) => <li key={row.id}><strong>{row.title}</strong>
      <small>{row.publishAt > now ? "Yayınlanacak" : "Yayınlandı"} · {time(row.publishAt)} · {[...targets.filter(({ announcementId }) => announcementId === row.id).map(({ role }) => roleNames[role]),
        row.public && "Etkinlik sayfası", row.emailEnabled && "E-posta"].filter(Boolean).join(", ")}</small>
      {row.publishAt > now && <ActionForm action={communicate} label="Geri çek" confirm="Bu duyuru yayınlanmadan silinsin mi?">{scope("withdraw")}<ScopeFields announcementId={row.id} /></ActionForm>}</li>)}</ul></section>
    <section className="card"><h2>E-posta şablonları</h2><p>Çift süslü parantez içindeki alanlar gönderim sırasında doldurulur.</p>
      {(Object.keys(templates) as TemplateKey[]).map((key) => {
        const saved = custom.find((row) => row.key === key);
        return <details key={key}><summary>{templates[key].label}{saved ? ` · Sürüm ${saved.version}` : " · Varsayılan"}</summary>
          <ActionForm action={communicate} label="Yeni sürümü kaydet">{scope("template")}
            <input type="hidden" name="key" value={key} />
            <p className="muted">Kullanılabilen alanlar: {templates[key].fields.map((field) => `{{${field}}}`).join(", ")}</p>
            <label>Konu<input name="subject" maxLength={200} defaultValue={saved?.subject ?? templates[key].subject} required /></label>
            <label>İleti<textarea name="body" maxLength={6000} defaultValue={saved?.body ?? templates[key].body} required /></label></ActionForm></details>;
      })}</section>
  </Shell>;
}

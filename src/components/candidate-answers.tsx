import { inspectAnswers, reviewText } from "../modules/admissions/assistant";
import { and, eq } from "drizzle-orm";
import { Suspense } from "react";
import { getDb } from "../db/client";
import { applicationAnswers, formFields } from "../db/schema";
import { githubProfile } from "../modules/admissions/github";

async function ReviewHints({ answers }: { answers: { key: string; value: unknown }[] }) {
  const text = reviewText(answers);
  if (!Object.keys(text).length) return <p>Aday deneyim, araç veya motivasyon alanlarını doldurmadı.</p>;
  const findings = await inspectAnswers(answers);
  const labels = { goal: "Motivasyon", project: "Deneyim", tool: "Teknik hazırlık" };
  if (!findings) return <p>Yerel model şu anda kullanılamıyor. Yanıtları doğrudan inceleyebilirsin.</p>;
  if (!findings.length) return <p>Model doğrudan alıntı bulamadı. Yanıtları kendin kontrol et.</p>;
  return <ul className="list">{findings.map(item => <li key={item.field}>
    <strong>{labels[item.detail]}</strong> “{item.quote}”
  </li>)}</ul>;
}

async function Profile({ url }: { url: string }) {
  const profile = await githubProfile(url);
  return <small>{profile ? `@${profile.login} · ${profile.public_repos} açık depo · ${profile.followers} takipçi` : "GitHub özeti alınamadı."}</small>;
}

export async function CandidateAnswers({ eventId, applicationId }: { eventId: string; applicationId: string }) {
  const answers = await getDb().select({ label: formFields.label, key: formFields.key, type: formFields.fieldType, value: applicationAnswers.value })
    .from(applicationAnswers).innerJoin(formFields, eq(formFields.id, applicationAnswers.fieldId))
    .where(and(eq(applicationAnswers.eventId, eventId), eq(applicationAnswers.applicationId, applicationId)))
    .orderBy(formFields.position);
  return <>
    <section className="review-hints">
      <h3>Yanıtlardan alıntılar</h3>
      <Suspense fallback={<p role="status">Yanıtlarda hedef, proje ve araç bilgisi aranıyor…</p>}>
        <ReviewHints answers={answers} />
      </Suspense>
      <small>Alıntıları asıl yanıtlarla karşılaştır. Transkripti ve öğrenci durumunu ayrıca doğrula. Kesin asil ve yedek listesine yalnızca hocaların kaydettiği puanlar ve ilan edilen bonuslar girer.</small>
    </section>
    {!!answers.length && <details><summary>Form yanıtları ve portfolyo</summary><dl>
    {answers.map(answer => {
      const value = String(answer.value);
      const url = answer.type === "url" ? URL.parse(value) : null;
      return <div key={answer.key} style={{ overflowWrap: "anywhere", marginBlock: "1rem" }}>
        <dt><strong>{answer.label}</strong></dt>
        <dd>{url && ["https:", "http:"].includes(url.protocol)
          ? <a href={url.href} target="_blank" rel="noopener noreferrer" className="underline">{value} ↗</a> : value}</dd>
        {answer.key === "github" && <dd><Suspense fallback="GitHub özeti yükleniyor…"><Profile url={value} /></Suspense></dd>}
      </div>;
    })}
  </dl></details>}</>;
}

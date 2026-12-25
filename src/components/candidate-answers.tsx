import { and, eq } from "drizzle-orm";
import { Suspense } from "react";
import { getDb } from "../db/client";
import { applicationAnswers, formFields } from "../db/schema";
import { githubProfile } from "../modules/admissions/github";

async function Profile({ url }: { url: string }) {
  const profile = await githubProfile(url);
  return <small>{profile ? `@${profile.login} · ${profile.public_repos} açık depo · ${profile.followers} takipçi` : "GitHub özeti alınamadı."}</small>;
}

export async function CandidateAnswers({ eventId, applicationId }: { eventId: string; applicationId: string }) {
  const answers = await getDb().select({ label: formFields.label, key: formFields.key, type: formFields.fieldType, value: applicationAnswers.value })
    .from(applicationAnswers).innerJoin(formFields, eq(formFields.id, applicationAnswers.fieldId))
    .where(and(eq(applicationAnswers.eventId, eventId), eq(applicationAnswers.applicationId, applicationId)))
    .orderBy(formFields.position);
  if (!answers.length) return null;
  return <details><summary>Form yanıtları ve portfolyo</summary><dl>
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
  </dl></details>;
}

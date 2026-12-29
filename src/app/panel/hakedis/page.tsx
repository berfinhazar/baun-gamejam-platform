import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "../../../components/shell";
import { getDb } from "../../../db/client";
import { payouts, trainingAssignments, trainingSessions } from "../../../db/schema";
import { formatMoney } from "../../../modules/events/money";
import { getActor } from "../../../modules/identity/access";

export default async function MyPayouts() {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  const records = await getDb().select({ assignment: trainingAssignments, session: trainingSessions, payout: payouts })
    .from(trainingAssignments).innerJoin(trainingSessions, eq(trainingSessions.id, trainingAssignments.sessionId))
    .leftJoin(payouts, eq(payouts.assignmentId, trainingAssignments.id))
    .where(eq(trainingAssignments.instructorId, actor.userId)).orderBy(desc(trainingSessions.startsAt), desc(payouts.version));
  const grouped = new Map<string, typeof records>();
  for (const record of records) {
    const group = grouped.get(record.assignment.id) ?? [];
    group.push(record);
    grouped.set(record.assignment.id, group);
  }
  return <Shell signedIn><h1 className="page-title">Eğitmen oturumları ve hakedişlerim</h1>
    {!records.length && <p>Atama bulunamadı.</p>}
    <div className="stack">{[...grouped.entries()].map(([key, group]) => <section className="card" key={key}>
      <h2><Link className="underline" href={`/panel/egitimler/${group[0].session.id}`}>{group[0].session.title}</Link></h2>
      {group[0].payout ? <ul className="list">{group.map(({ payout }, index) => payout && <li key={payout.id}>
        {payout.approvedMinutes} dk · {formatMoney(payout.amountMinor, payout.currency)} · {index > 0 ? "Önceki onay" : payout.status === "paid" ? "Ödendi" : "Onaylandı"}
        {payout.paidAt && <small>{payout.paidAt.toLocaleDateString("tr", { timeZone: "Europe/Istanbul" })} · {payout.note}</small>}
      </li>)}</ul> : <p>Hakediş henüz onaylanmadı.</p>}
    </section>)}</div>
  </Shell>;
}

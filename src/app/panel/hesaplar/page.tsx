import { asc, gt } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Shell } from "../../../components/shell";
import { AuthForm } from "../../../components/auth-form";
import { getActor } from "../../../modules/identity/access";
import { getDb } from "../../../db/client";
import { users } from "../../../db/schema";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ after?: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  if (!actor.systemAdmin) notFound();

  const cursor = z.uuid().safeParse((await searchParams).after);
  const page = await getDb().select({
    id: users.id, name: users.name, email: users.email, active: users.active,
  }).from(users).where(cursor.success ? gt(users.id, cursor.data) : undefined)
    .orderBy(asc(users.id)).limit(21);

  return (
    <Shell signedIn>
      <h1 className="page-title">Hesaplar</h1>
      <ul className="list">
        {page.slice(0, 20).map((user) => (
          <li key={user.id} className="card">
            <strong>{user.name}</strong>
            <small>{user.email} · {user.active ? "Etkin" : "Pasif"}</small>
            {user.id !== actor.userId && <AuthForm endpoint="/api/auth/account-status" fields={[]} secondary
              submit={user.active ? "Pasifleştir" : "Etkinleştir"}
              confirmation={user.active ? "Hesap pasifleştirilsin ve açık oturumlar sonlandırılsın mı?" : undefined}
              values={{ userId: user.id, active: !user.active }} />}
          </li>
        ))}
      </ul>
      {page.length > 20 && <div className="form"><Link className="button button-secondary" href={`?after=${page[19].id}`}>Sonraki sayfa</Link></div>}
    </Shell>
  );
}

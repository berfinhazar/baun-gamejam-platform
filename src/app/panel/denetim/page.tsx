import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AuditList } from "../../../components/audit-list";
import { Shell } from "../../../components/shell";
import { getActor } from "../../../modules/identity/access";
import { canAccess } from "../../../modules/identity/policy";
import { auditTrail } from "../../../modules/operations/audit";

export default async function SystemAudit({ searchParams }: { searchParams: Promise<{ q?: string; sayfa?: string }> }) {
  const actor = await getActor(await headers());
  if (!actor) redirect("/giris");
  if (!canAccess(actor, { kind: "system" })) notFound();
  const search = await searchParams;
  const query = typeof search.q === "string" ? search.q : "";
  const page = Math.min(1000, Math.max(1, Math.trunc(Number(search.sayfa)) || 1));
  return <Shell signedIn wide><h1 className="page-title">Sistem denetimi</h1><AuditList trail={await auditTrail({ query, page })} base="/panel/denetim" query={query} page={page} showEvent /></Shell>;
}

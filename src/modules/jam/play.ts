import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import { getDb } from "../../db/client";
import { events, files, gamePublications, games, juryAssignments, jurySelections, submissions, teamMembers } from "../../db/schema";
import { getObject } from "../delivery/storage";
import { authSettings } from "../identity/auth";
import type { Principal } from "../identity/policy";
import { openPackage } from "./package";

const hour = 3_600_000;

function signature(submissionId: string, expiry: string) {
  return createHmac("sha256", authSettings().secret).update(`game:${submissionId}:${expiry}`).digest("base64url");
}

/**
 * Opak origin'deki oyun alt dosyalarını çerezsiz ister. Bu yüzden sayfayı açan kişinin
 * yetkisi burada denetlenir ve adres 4–5 saatlik imzayla sunulur.
 */
export function playUrl(submissionId: string, now = Date.now()) {
  const expiry = String((Math.floor(now / hour) + 5) * hour);
  return `/oyun-dosyasi/${submissionId}/${expiry}.${signature(submissionId, expiry)}/index.html`;
}

export function validPlayKey(submissionId: string, key: string, now = Date.now()) {
  const [expiry, digest, ...rest] = key.split(".");
  if (rest.length || !/^\d{13}$/.test(expiry ?? "") || !digest || Number(expiry) <= now) return false;
  const expected = Buffer.from(signature(submissionId, expiry));
  const actual = Buffer.from(digest);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const cache = new Map<string, Promise<Map<string, Uint8Array>>>();

/** Son iki paketi bellekte tutar. Büyük paketler birikmez. */
export function loadPackage(storageKey: string) {
  const known = cache.get(storageKey);
  if (known) { cache.delete(storageKey); cache.set(storageKey, known); return known; }
  const loading = getObject(storageKey).then(openPackage);
  cache.set(storageKey, loading);
  loading.catch(() => cache.delete(storageKey));
  if (cache.size > 2) cache.delete(cache.keys().next().value!);
  return loading;
}

export async function packageKey(submissionId: string) {
  const [row] = await getDb().select({ key: files.storageKey }).from(submissions)
    .innerJoin(files, eq(files.id, submissions.artifactId))
    .where(and(eq(submissions.id, submissionId), eq(files.scanState, "clean"), eq(files.access, "games")));
  return row?.key;
}

/** Yayınlanan sürüm herkese, diğerleri yalnız takıma, organizatöre ve atanmış jüriye açıktır. */
export async function canSeeSubmission(actor: Principal | null, submissionId: string) {
  const db = getDb();
  const [published] = await db.select({ id: gamePublications.id }).from(gamePublications).innerJoin(events, eq(events.id, gamePublications.eventId))
    .where(and(eq(gamePublications.submissionId, submissionId), lte(gamePublications.publishedAt, new Date()), inArray(events.status, ["published", "archived"])));
  if (published) return true;
  if (!actor) return false;
  const [scope] = await db.select({ eventId: submissions.eventId, teamId: games.teamId }).from(submissions)
    .innerJoin(games, eq(games.id, submissions.gameId)).where(eq(submissions.id, submissionId));
  if (!scope) return false;
  const roles = actor.roles.filter(({ eventId }) => eventId === scope.eventId).map(({ role }) => role);
  if (roles.includes("organizer")) return true;
  if (roles.includes("juror")) {
    const [assigned] = await db.select({ id: juryAssignments.id }).from(juryAssignments)
      .innerJoin(jurySelections, eq(jurySelections.id, juryAssignments.selectionId))
      .where(and(eq(juryAssignments.jurorId, actor.userId), eq(jurySelections.submissionId, submissionId)));
    if (assigned) return true;
  }
  if (!roles.includes("participant")) return false;
  const [member] = await db.select({ id: teamMembers.id }).from(teamMembers).where(and(eq(teamMembers.teamId, scope.teamId),
    eq(teamMembers.userId, actor.userId), isNotNull(teamMembers.joinedAt), isNull(teamMembers.leftAt)));
  return Boolean(member);
}

import { getDb } from "../../../db/client";
import { getActor } from "../../../modules/identity/access";
import { authSettings } from "../../../modules/identity/auth";
import { demoEnabled } from "../../../modules/identity/demo";
import { consumeSignInAttempt } from "../../../modules/identity/rate-limit";
import { personalExport } from "../../../modules/privacy/export";

export async function GET(request: Request) {
  const actor = await getActor(request.headers);
  if (!actor) return new Response(null, { status: 401 });
  // Demo hesaplarını birden çok kişi kullanır; hesap sahibinin verisi sayılacak bir şey yoktur.
  if (demoEnabled() && actor.email.endsWith("@gamejam.example.test")) return new Response("Ortak demo hesabında kapalı.", { status: 403 });
  if (!await consumeSignInAttempt(getDb(), authSettings().secret, "export", actor.userId, 5)) return new Response(null, { status: 429, headers: { "Retry-After": "900" } });
  return new Response(JSON.stringify(await personalExport(actor.userId), null, 2), { headers: {
    "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="verilerim.json"', "Cache-Control": "private, no-store",
  } });
}

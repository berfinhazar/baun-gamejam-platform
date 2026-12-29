import { z } from "zod";
import { authSettings } from "../../../../../modules/identity/auth";
import { gamePolicy } from "../../../../../modules/identity/headers";
import { gameContentType } from "../../../../../modules/jam/package";
import { loadPackage, packageKey, validPlayKey } from "../../../../../modules/jam/play";

export async function GET(_: Request, { params }: { params: Promise<{ submission: string; key: string; path: string[] }> }) {
  const { submission, key, path } = await params;
  if (!z.uuid().safeParse(submission).success || !validPlayKey(submission, key)) return new Response(null, { status: 404 });
  const storageKey = await packageKey(submission);
  const files = storageKey ? await loadPackage(storageKey).catch(() => null) : null;
  const name = path.join("/");
  const body = files?.get(name);
  const type = gameContentType(name);
  if (!body || !type) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(body), { headers: {
    "Content-Type": type,
    "Content-Security-Policy": gamePolicy(authSettings().origin, `/oyun-dosyasi/${submission}/${key}/`),
    // Opak origin'den gelen modül ve fetch istekleri CORS ister. Yanıt çerez taşımaz.
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "private, max-age=3600",
  } });
}

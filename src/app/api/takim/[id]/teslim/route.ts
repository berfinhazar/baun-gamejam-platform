import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../../../../../db/client";
import { DomainError } from "../../../../../modules/events/service";
import { getActor } from "../../../../../modules/identity/access";
import { authSettings } from "../../../../../modules/identity/auth";
import { consumeSignInAttempt } from "../../../../../modules/identity/rate-limit";
import { submitGame } from "../../../../../modules/jam/submit";

export const runtime = "nodejs";
const maxBody = 60 * 1024 * 1024;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const settings = authSettings();
  const fail = (message: string, status: number) => Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("origin") !== settings.origin) return fail("İstek kaynağı geçersiz.", 403);
  const actor = await getActor(request.headers);
  if (!actor) return fail("Oturumun kapandı. Yeniden giriş yap.", 401);
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return fail("Takım bulunamadı.", 404);
  const length = Number(request.headers.get("content-length"));
  if (!length || length > maxBody) return fail("Teslim en fazla 60 MB olabilir.", 413);
  if (!await consumeSignInAttempt(getDb(), settings.secret, "game-submit", actor.userId, 20)) return fail("Çok fazla teslim denemesi. 15 dakika sonra yeniden dene.", 429);
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Form okunamadı.", 400);
  try {
    const submission = await submitGame(actor.userId, id.data, form);
    revalidatePath(`/panel/takim/${id.data}`);
    return Response.json({ message: `Sürüm ${submission.version} teslim edildi.` }, { status: 201 });
  } catch (error) {
    if (error instanceof DomainError) return fail(error.message, 400);
    console.error("Oyun teslimi kaydedilemedi.");
    return fail("Teslim kaydedilemedi. Biraz sonra yeniden dene.", 500);
  }
}

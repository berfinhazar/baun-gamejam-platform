import { demoEnabled } from "../../../modules/identity/demo";
import { demoDocument, isDemoVariant } from "../../../modules/admissions/demo-document";

export async function GET(request: Request) {
  const variant = new URL(request.url).searchParams.get("belge");
  if (!demoEnabled() || !isDemoVariant(variant)) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await demoDocument(variant)), { headers: {
    "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename=transkript-" + variant + ".pdf",
    "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
  } });
}

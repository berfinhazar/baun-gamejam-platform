import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { pagePolicy } from "./modules/identity/headers";

// Sayfa yanıtları için her istekte yeni nonce üretir. API ve Server Action
// gövdeleri proxy tarafından tamponlanmasın diye matcher dışında kalır.
export function proxy(request: NextRequest) {
  const nonce = randomBytes(16).toString("base64");
  const policy = pagePolicy(nonce, {
    gamesOrigin: process.env.GAMES_ORIGIN,
    secure: process.env.BETTER_AUTH_URL?.startsWith("https:") ?? false,
    development: process.env.NODE_ENV === "development",
  });
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [{
    source: "/((?!api/|oyun-dosyasi/|_next/static|_next/image|world/|favicon.ico).*)",
    missing: [{ type: "header", key: "next-action" }],
  }],
};

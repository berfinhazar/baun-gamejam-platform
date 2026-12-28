import { demoEnabled, demoLogin, quickRoles, teacherAccount } from "../../../../modules/identity/demo";
import { after } from "next/server";
import { z } from "zod";
import { getDb } from "../../../../db/client";
import { authSettings, getAuth } from "../../../../modules/identity/auth";
import { setAccountActive } from "../../../../modules/identity/account-admin";
import { consumePasswordToken } from "../../../../modules/identity/credentials";
import { getActor } from "../../../../modules/identity/access";
import { queuePasswordReset } from "../../../../modules/identity/recovery";
import { clientAddress, consumeSignInAttempt } from "../../../../modules/identity/rate-limit";

export const runtime = "nodejs";

const signIn = "/api/auth/sign-in/email";
const signOut = "/api/auth/sign-out";
const recovery = "/api/auth/complete-password";
const forgotten = "/api/auth/forgot-password";
const allowed = new Set(["/api/auth/demo", signIn, signOut, recovery, forgotten, "/api/auth/account-status", "/api/auth/update-user", "/api/auth/change-password", "/api/auth/revoke-other-sessions"]);

function withoutSessionToken(response: Response) {
  if (!response.ok) return response;
  const headers = new Headers({ "Cache-Control": "no-store" });
  for (const cookie of response.headers.getSetCookie()) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 204, headers });
}

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  const path = new URL(request.url).pathname;
  if (!allowed.has(path)) return new Response(null, { status: 404 });

  const settings = authSettings();
  if (request.headers.get("origin") !== settings.origin) return new Response(null, { status: 403 });

  const address = clientAddress(request.headers);
  const db = getDb();
  if (!await consumeSignInAttempt(db, settings.secret, path, address, path === signIn ? 60 : 120)) {
    return Response.json({ message: "Çok fazla istek. Daha sonra yeniden dene." }, { status: 429, headers: { "Retry-After": "900" } });
  }

  if (path === "/api/auth/demo") {
    if (!demoEnabled()) return new Response(null, { status: 404 });
    const data = await request.formData().catch(() => null);
    const role = data?.get("role");
    if (typeof role !== "string" || !Object.hasOwn(quickRoles, role)) return new Response(null, { status: 400 });
    const response = await getAuth().handler(new Request(new URL(signIn, settings.origin), {
      method: "POST", headers: { "Content-Type": "application/json", Origin: settings.origin },
      body: JSON.stringify({ email: role + "@gamejam.example.test", password: process.env.DEMO_PASSWORD, rememberMe: false }),
    }));
    const headers = new Headers({ Location: response.ok ? "/panel" : "/giris?demo=failed", "Cache-Control": "no-store" });
    for (const cookie of response.headers.getSetCookie()) headers.append("Set-Cookie", cookie);
    return new Response(null, { status: 303, headers });
  }
  if (demoEnabled() && ["/api/auth/account-status", "/api/auth/change-password", "/api/auth/update-user", "/api/auth/revoke-other-sessions"].includes(path)) {
    return Response.json({ message: "Ortak demo hesaplarının bilgileri kilitli." }, { status: 403 });
  }

  if (path === signIn) {
    const body = await request.json().catch(() => null);
    const payload = credentials.safeParse(demoEnabled() && typeof body?.email === "string"
      ? { ...body, email: demoLogin(body.email) } : body);
    if (!payload.success) return Response.json({ message: "E-posta veya parola geçersiz." }, { status: 400 });
    // Many people share the published account. A per-account limit would let one visitor lock out the instructor.
    const shared = payload.data.email === teacherAccount()?.email;
    if (!shared && !await consumeSignInAttempt(db, settings.secret, "account", payload.data.email, 10)) {
      return Response.json({ message: "Çok fazla giriş denemesi. Daha sonra yeniden dene." }, { status: 429, headers: { "Retry-After": "900" } });
    }
    const response = await getAuth().handler(new Request(request.url, {
      method: "POST", headers: request.headers,
      body: JSON.stringify({ ...payload.data, rememberMe: false }),
    }));
    return response.ok ? withoutSessionToken(response) : Response.json({ message: "E-posta veya parola geçersiz." }, { status: 401 });
  }

  if (path === forgotten) {
    const payload = credentials.pick({ email: true }).safeParse(await request.json().catch(() => null));
    if (!payload.success) return Response.json({ message: "Geçerli bir e-posta adresi gir." }, { status: 400 });
    // Yanıt hesabın varlığını ele vermez. İş, yanıt süresini etkilememesi için sonrasında yapılır.
    const email = demoEnabled() ? demoLogin(payload.data.email) : payload.data.email;
    // Ortak demo hesaplarının parolası bu yolla değiştirilemez.
    const locked = demoEnabled() && email.endsWith("@gamejam.example.test");
    if (!locked && await consumeSignInAttempt(db, settings.secret, "forgot-password", email, 3)) {
      after(() => queuePasswordReset(db, email, settings.origin).catch(() => console.error("Sıfırlama isteği kuyruğa alınamadı.")));
    }
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  if (path === recovery) {
    const payload = z.object({
      token: z.string().length(43), purpose: z.enum(["activate", "reset"]), password: z.string().min(12).max(128),
    }).safeParse(await request.json().catch(() => null));
    if (!payload.success || !await consumePasswordToken(db, payload.data.token, payload.data.purpose, payload.data.password)) {
      return Response.json({ message: "Bağlantı veya parola geçersiz. Bağlantının süresi dolmuş olabilir." }, { status: 400 });
    }
    return new Response(null, { status: 204 });
  }

  const actor = path === signOut ? null : await getActor(request.headers);
  if (path !== signOut && !actor) return new Response(null, { status: 401 });

  if (path === "/api/auth/account-status") {
    if (!actor?.systemAdmin) return new Response(null, { status: 403 });
    const payload = z.object({ userId: z.uuid(), active: z.boolean() }).safeParse(await request.json().catch(() => null));
    if (!payload.success || !await setAccountActive(actor.userId, payload.data.userId, payload.data.active)) {
      return Response.json({ message: "Hesap durumu değiştirilemedi." }, { status: 400 });
    }
    return new Response(null, { status: 204 });
  }

  if (path === "/api/auth/update-user") {
    const profile = z.object({ name: z.string().trim().min(1).max(100) }).safeParse(await request.json().catch(() => null));
    if (!profile.success) return Response.json({ message: "Geçerli bir ad gir." }, { status: 400 });
    return getAuth().handler(new Request(request.url, {
      method: "POST", headers: request.headers, body: JSON.stringify(profile.data),
    }));
  }

  if (path === "/api/auth/change-password") {
    const payload = z.object({
      currentPassword: z.string().min(1).max(128), newPassword: z.string().min(12).max(128),
    }).safeParse(await request.json().catch(() => null));
    if (!payload.success) return Response.json({ message: "Parola alanlarını kontrol et." }, { status: 400 });

    const response = await getAuth().handler(new Request(request.url, {
      method: "POST", headers: request.headers,
      body: JSON.stringify({ ...payload.data, revokeOtherSessions: true }),
    }));
    return withoutSessionToken(response);
  }

  return withoutSessionToken(await getAuth().handler(request));
}

/**
 * Çalışan yerel sunucuda sayfa yanıt sürelerini ölçer. Yalnızca okuma isteği gönderir.
 * node --env-file=.env scripts/measure.mjs
 */
import { performance } from "node:perf_hooks";

const origin = new URL(process.env.MEASURE_URL ?? process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3318").origin;
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname)) throw new Error("Ölçüm yalnızca yerel sunucuda yapılır.");
const event = "/panel/etkinlikler/c0de0000-0000-4000-8000-000000000100";
const pages = [
  ["Ana sayfa", "/"], ["Etkinlik sayfası", "/etkinlik/demo-egitim"], ["Arşiv", "/arsiv"], ["Başvuru formu", "/kayit"],
  ["Aday sıralaması (70 aday)", `${event}/siralama`, "organizer"], ["Başvurular (70 aday)", `${event}/basvurular`, "organizer"],
  ["İstatistikler", `${event}/istatistik`, "organizer"], ["Denetim kaydı", `${event}/denetim`, "organizer"],
];
const requests = 150;
const concurrency = 10;

async function signIn(role) {
  const response = await fetch(`${origin}/api/auth/sign-in/email`, { method: "POST", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email: `${role}@gamejam.example.test`, password: process.env.DEMO_PASSWORD }) });
  if (!response.ok) throw new Error(`${role} girişi başarısız: ${response.status}`);
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
}

const cookie = await signIn("organizer");
const at = (sorted, ratio) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))].toFixed(0);
console.log(`${requests} istek, ${concurrency} eş zamanlı bağlantı\n\n| Sayfa | p50 (ms) | p95 (ms) | En uzun (ms) | İstek/sn | Hata |\n|---|---|---|---|---|---|`);
for (const [label, path, role] of pages) {
  const headers = { ...(role ? { cookie } : {}), "accept-encoding": "gzip" };
  const visit = async () => {
    const start = performance.now();
    const response = await fetch(origin + path, { headers, redirect: "manual" });
    await response.arrayBuffer();
    return { time: performance.now() - start, ok: response.status === 200 };
  };
  await visit();
  const results = [];
  let left = requests;
  const began = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => { while (left-- > 0) results.push(await visit()); }));
  const seconds = (performance.now() - began) / 1000;
  const times = results.map(({ time }) => time).sort((a, b) => a - b);
  console.log(`| ${label} | ${at(times, 0.5)} | ${at(times, 0.95)} | ${at(times, 1)} | ${(requests / seconds).toFixed(0)} | ${results.filter(({ ok }) => !ok).length} |`);
}

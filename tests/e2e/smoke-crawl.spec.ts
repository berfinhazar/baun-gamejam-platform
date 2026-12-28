import { expect, test, type Page } from "@playwright/test";

const roles = ["visitor", "applicant", "participant", "instructor", "assistant", "juror", "organizer", "administrator"] as const;
const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3321";
const origin = new URL(base).origin;
const defaults = ["/", "/arsiv", "/kayit", "/giris"];
const fixtureRoutes = ["/etkinlik/demo-basvuru", "/etkinlik/demo-egitim", "/etkinlik/demo-arsiv", "/etkinlik/demo-arsiv/oyun/kayip-sinyal"];
const roleRoutes = {
  visitor: [],
  applicant: ["/panel/davetler"],
  participant: ["/panel/egitimler", "/panel/belgeler"],
  instructor: ["/panel/hakedis"],
  assistant: ["/panel/hakedis"],
  juror: ["/panel/juri"],
  organizer: ["/panel/etkinlikler/c0de0000-0000-4000-8000-000000000100/basvurular"],
  administrator: ["/panel/hesaplar"],
} satisfies Record<typeof roles[number], string[]>;

async function open(page: Page, route: string) {
  const response = await page.goto(route, { waitUntil: "domcontentloaded" });
  // /kayit önce yükleniyor ekranını gösterir, sonra forma yönlenir.
  await expect(page.locator(".apply-loading")).toHaveCount(0);
  await page.locator("main").first().waitFor({ state: "visible" });
  return response?.status() ?? 0;
}

for (const role of roles) {
  test(`${role} rotaları, bağlantıları ve görünür kontrolleri`, async ({ page }, info) => {
    test.skip(process.env.APP_ENV !== "test" || !process.env.DEMO_PASSWORD, "Sentetik APP_ENV=test ve DEMO_PASSWORD gerekli.");
    const findings = new Set<string>();
    const deferred: string[] = [];
    const routes = [ ...defaults, ...fixtureRoutes, ...(role === "visitor" ? [] : ["/panel", "/hesap", ...roleRoutes[role]]) ];
    const visited = new Set<string>();

    await page.context().route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin || ["blob:", "data:"].includes(url.protocol)) await route.continue();
      else await route.abort();
    });
    page.on("pageerror", (error) => findings.add(`JS: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().includes("ERR_FAILED")) findings.add(`Konsol: ${message.text()}`);
    });
    page.on("response", (response) => {
      if (response.url().startsWith(origin + "/") && response.status() >= 400 && !response.url().endsWith("/favicon.ico")) {
        const url = new URL(response.url());
        findings.add(`HTTP ${response.status()}: ${url.pathname}`);
      }
    });

    if (role !== "visitor") {
      await open(page, "/giris");
      await page.getByLabel("E-posta", { exact: true }).fill(`${role}@gamejam.example.test`);
      await page.getByLabel("Parola", { exact: true }).fill(process.env.DEMO_PASSWORD!);
      await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
      await expect(page).toHaveURL(/\/panel$/u);
    }

    while (routes.length && visited.size < 34) {
      const path = routes.shift()!;
      if (visited.has(path)) continue;
      visited.add(path);
      const status = await open(page, path);
      if (status >= 400 || status === 0) findings.add(`Navigasyon ${status}: ${path}`);
      const visibleText = await page.locator("main:visible").first().innerText();
      const marker = visibleText.match(/\b(yakında|TODO|mock|placeholder|lorem ipsum)\b/iu);
      if (marker) findings.add(`Geçici içerik ${path}: ${marker[0]}`);

      for (const href of await page.locator("a[href]:visible").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href") ?? ""))) {
        if (href === "#") findings.add(`Boş bağlantı: ${path}`);
        const target = new URL(href, page.url());
        if (target.origin !== origin) {
          deferred.push(`Harici bağlantı: ${path} → ${target.origin}`);
          continue;
        }
        if (target.hash && target.pathname === new URL(page.url()).pathname) {
          const id = decodeURIComponent(target.hash.slice(1));
          if (id && !await page.evaluate((id) => Boolean(document.getElementById(id)), id)) findings.add(`Eksik sayfa içi hedef: ${path}#${id}`);
        }
        if (/^\/(api|oyun-dosyasi)\//u.test(target.pathname)) {
          deferred.push(`Dosya/API bağlantısı: ${path} → ${target.pathname}`);
          continue;
        }
        const targetRoute = target.pathname + target.search;
        if (!visited.has(targetRoute) && !routes.includes(targetRoute)) routes.push(targetRoute);
      }

      for (const button of await page.locator("button:visible").all()) {
        if (await button.isDisabled()) continue;
        const name = (await button.innerText()).trim() || await button.getAttribute("aria-label") || "";
        const inForm = await button.evaluate((element) => Boolean(element.closest("form")));
        if (inForm || /çıkış/i.test(name)) {
          deferred.push(`Yazma veya kimlik işlemi: ${path} · ${name}`);
          continue;
        }
        if (/kaydır/u.test(name)) {
          const rail = page.locator(".world-projects");
          if (!await rail.count()) { findings.add(`Kaydırma alanı yok: ${path}`); continue; }
          await button.click();
          continue;
        }
        deferred.push(`Bağlama özel düğme: ${path} · ${name}`);
      }
    }

    await info.attach("kapsam", { body: JSON.stringify({ role, visited: [...visited], deferred: [...new Set(deferred)], queued: routes.length, findings: [...findings] }, null, 2), contentType: "application/json" });
    console.log(`${role}: ${visited.size} rota, ${new Set(deferred).size} ayrı akış gerektiren kontrol, ${findings.size} bulgu`);
    expect([...findings]).toEqual([]);
  });
}

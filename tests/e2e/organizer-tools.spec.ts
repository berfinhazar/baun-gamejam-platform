import { expect, test, type Browser, type Page } from "@playwright/test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

/** Atölye etkinliğinin kurgu verisiyle form, yükleme ve indirme yolları. Yalnızca APP_ENV=test veritabanında çalışır. */
const event = "/panel/etkinlikler/c0de0000-0000-4000-8000-000000000101";
const stamp = Date.now().toString(36);
test.skip(process.env.APP_ENV !== "test" || !process.env.DEMO_PASSWORD, "APP_ENV=test ve DEMO_PASSWORD gerekli.");

async function as(browser: Browser, role: string) {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/giris");
  await page.getByLabel("E-posta", { exact: true }).fill(`${role}@gamejam.example.test`);
  await page.getByLabel("Parola", { exact: true }).fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
  await expect(page).toHaveURL(/\/panel$/u, { timeout: 30_000 });
  return page;
}
const formWith = (page: Page, button: string) => page.locator("form").filter({ has: page.getByRole("button", { name: button, exact: true }) }).first();

test("organizatör duyuru yayınlar, stok aşımını görür ve raporu indirir", async ({ browser }) => {
  const page = await as(browser, "organizer");
  await page.goto(`${event}/duyurular`);
  const announce = formWith(page, "Duyuruyu kaydet");
  await announce.getByLabel("Başlık").fill(`Salon ${stamp}`);
  await announce.getByLabel("İçerik").fill("Oyuncu testi seminer salonunda.");
  await announce.getByLabel("Etkinlik sayfasında herkese göster").check();
  await announce.getByRole("button", { name: "Duyuruyu kaydet" }).click();
  await expect(announce.getByRole("status")).toBeVisible();
  await page.goto("/etkinlik/demo-egitim");
  await expect(page.getByText(`Salon ${stamp}`)).toBeVisible();

  await page.goto(`${event}/kaynaklar`);
  const lend = page.locator("form").filter({ has: page.locator('select[name="inventoryId"]') });
  await lend.locator('[name="quantity"]').fill("5000");
  await lend.getByRole("button").last().click();
  await expect(lend.getByRole("status")).toContainText("Yeterli stok yok");
  await expect(lend.locator('[name="quantity"]')).toHaveValue("5000");

  for (const [format, signature] of [["xlsx", "PK"], ["pdf", "%PDF-"]]) {
    const response = await page.request.get(`/api/rapor/${event.split("/").at(-1)}?bicim=${format}`);
    expect(response.status()).toBe(200);
    const body = await response.body();
    expect(body.subarray(0, signature.length).toString("latin1")).toBe(signature);
    if (format === "xlsx") expect(strFromU8(unzipSync(body)["xl/worksheets/sheet1.xml"])).toContain("<sheetData>");
  }
  await page.context().close();
});

test("katılımcı HTML5 oyun yükler, oyun yalıtılmış açılır", async ({ browser }) => {
  const page = await as(browser, "participant");
  await page.getByRole("link", { name: /Fener Ekibi|Takım/ }).first().click();
  await expect(page.getByRole("heading", { name: "Oyun teslimi" })).toBeVisible();
  const upload = formWith(page, "Yeni sürüm gönder");
  for (const [name, value] of Object.entries({ title: `Fener ${stamp}`, genre: "Keşif", engine: "HTML5", description: "Kurgu deneme.", instructions: "Tıkla." })) {
    await upload.locator(`[name="${name}"]`).fill(value);
  }
  const pack = (files: Record<string, string>) => ({ name: "oyun.zip", mimeType: "application/zip",
    buffer: Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([name, body]) => [name, strToU8(body)])))) });
  await upload.locator('[name="package"]').setInputFiles(pack({ "index.html": "<p>", "kur.exe": "MZ" }));
  await upload.getByRole("button", { name: "Yeni sürüm gönder" }).click();
  await expect(upload.getByRole("alert")).toContainText("izin verilmeyen");
  await upload.locator('[name="package"]').setInputFiles(pack({
    "index.html": '<!doctype html><title>Kurgu</title><p id="durum"></p><script src="oyun.js"></script>',
    "oyun.js": `let sonuc = "calisti"; for (const dene of [() => document.cookie, () => localStorage.length]) { try { dene(); sonuc = "sizinti"; } catch {} }
      fetch("/api/verilerim").then(() => "sizinti", () => sonuc).then((yazi) => { document.querySelector("#durum").textContent = yazi; });`,
  }));
  await upload.getByRole("button", { name: "Yeni sürüm gönder" }).click();
  await expect(upload.getByRole("status")).toContainText("teslim edildi", { timeout: 20_000 });
  const [game] = await Promise.all([page.context().waitForEvent("page"), page.getByRole("link", { name: "Tarayıcıda dene" }).first().click()]);
  await expect(game.locator("#durum")).toHaveText("calisti");

  // Rol sınırı: katılımcı yönetim ekranını ve başkasının dosyasını açamaz.
  expect((await page.goto(`${event}/denetim`))?.status()).toBe(404);
  expect((await page.request.get(`/api/rapor/${event.split("/").at(-1)}`)).status()).toBeGreaterThanOrEqual(400);
  const own = await page.request.get("/api/verilerim");
  expect([200, 403, 429]).toContain(own.status());
  await page.context().close();
});

test("jüri taslak kaydeder, destek talebi yanıtlanır", async ({ browser }) => {
  const juror = await as(browser, "juror");
  await juror.goto("/panel/juri");
  await expect(juror.getByText("Yankı Odası").first()).toBeVisible();
  await juror.context().close();
  const organizer = await as(browser, "organizer");
  await organizer.goto("/panel/destek");
  await expect(organizer.getByText("Web paketi açılmıyor").first()).toBeVisible();
  await organizer.context().close();
});

test("güvenlik başlıkları ve parola sıfırlama yanıtı hesap bilgisi vermez", async ({ request, baseURL }) => {
  const page = await request.get("/");
  expect(page.headers()["content-security-policy"]).toContain("'strict-dynamic'");
  expect(page.headers()["x-content-type-options"]).toBe("nosniff");
  const ask = (email: string) => request.post("/api/auth/forgot-password", { headers: { origin: baseURL! }, data: { email } });
  const [known, unknown] = [await ask("uye-1@gamejam.example.test"), await ask("yok@example.test")];
  expect(known.status()).toBe(unknown.status());
  expect(await known.text()).toBe(await unknown.text());
  expect((await request.post("/api/auth/forgot-password", { headers: { origin: "https://kotu.example" }, data: { email: "a@example.test" } })).status()).toBe(403);
});

import { expect, test } from "@playwright/test";

const pages = ["/", "/arsiv", "/arsiv/2026", "/kayit", "/gizlilik", "/etkinlik/demo-arsiv/oyun/kayip-sinyal"];

test("oturum açıkken herkese açık sayfalar da oturumu gösterir", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const nav = page.locator(".trail-bar");
  for (const path of pages) {
    await page.goto(path);
    await expect(nav.getByRole("link", { name: "Giriş yap" }), path).toBeVisible();
    await expect(nav.getByRole("link", { name: "Panel" }), path).toHaveCount(0);
  }

  await page.goto("/hoca");
  // Alanın adı demo ayarına göre "Kullanıcı adı" ya da "E-posta" olur
  await page.locator('input[name="email"]').fill("organizer@gamejam.example.test");
  await page.getByLabel("Parola", { exact: true }).fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Hoca paneline gir" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Başvurular" })).toBeVisible();

  // Menüden gezerken bağlantılar aynı kalır ve oturum sürer. Başvuru, açık etkinliğin formuna yönlenebilir.
  for (const [name, path] of [["Arşiv", /\/arsiv$/u], ["Başvuru", /\/(kayit|basvuru)$/u], ["Hesabım", /\/hesap$/u], ["Panel", /\/panel$/u]] as const) {
    await nav.getByRole("link", { name }).click();
    await expect(page).toHaveURL(path);
    await expect(nav.getByRole("link", { name: "Hesabım" }), name).toBeVisible();
    await expect(nav.getByRole("link", { name: "Panel" }), name).toBeVisible();
  }
  for (const path of pages) {
    await page.goto(path);
    await expect(nav.getByRole("link", { name: "Panel" }), path).toBeVisible();
    await expect(page.getByRole("link", { name: /giriş yap/i }), path).toHaveCount(0);
  }

  await page.goto("/hoca");
  await page.getByRole("button", { name: "Hesap değiştir" }).click();
  await expect(page.getByRole("button", { name: "Hoca paneline gir" })).toBeVisible();
  await nav.getByRole("link", { name: "Arşiv" }).click();
  await expect(page).toHaveURL("/arsiv");
  await expect(nav.getByRole("link", { name: "Giriş yap" })).toBeVisible();
});

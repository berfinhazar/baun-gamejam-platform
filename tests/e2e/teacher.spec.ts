import { expect, test } from "@playwright/test";

const baseURL = "http://127.0.0.1:3318";
test.use({ baseURL, channel: "chrome", reducedMotion: "reduce" });
test.skip(process.env.LOCAL_DEMO_TEST !== "true", "Yalnızca ayrılmış yerel demo");

for (const slug of ["kayip-sinyal", "kristal-hafiza"]) {
  test(slug + " ayrı origin üzerinde oynanabiliyor", async ({ page }) => {
    await page.goto("/etkinlik/demo-arsiv/oyun/" + slug);
    await page.getByRole("link", { name: /Şimdi oyna/ }).click();
    await expect(page.locator("iframe")).toHaveAttribute("src", "http://localhost:3319/" + slug + "/index.html");
    const game = page.frameLocator("iframe");
    if (slug === "kayip-sinyal") {
      await game.locator("#start").click();
      await expect(game.locator("#start")).not.toHaveText("Başlat");
    } else {
      const tile = game.locator("#tiles button").first();
      await tile.click();
      await expect(tile).not.toHaveText("?");
    }
  });
}

test("Boş başvuru, kod, hoca incelemesi ve liste önizlemesi", async ({ page }) => {
  await page.goto("/kayit");
  const serial = String(Date.now()).slice(-9);
  const name = "Kamp Oyuncusu " + serial;
  const main = page.locator(".apply-main");
  await expect(main.locator('[name="fullName"]')).toHaveValue("");
  await expect(main.locator('[name="studentNumber"]')).toHaveValue("");
  await page.getByPlaceholder("Bir takma ad gir").fill("test" + serial);
  await page.getByRole("button", { name: "Doğrulama kodunu göster" }).click();
  const text = await page.locator(".apply-sidebar .action-feedback").innerText();
  const code = text.match(/[A-F0-9]{12}/)?.[0];
  if (!code) throw Error("Kod alınamadı");
  const values = { code, fullName:name, phone:"0000000000", studentNumber:serial, classYear:"2", gpa:"3.25",
    "custom.tools":"Godot ve Blender", "custom.experience":"Bulmaca oyunu yaptım.", "custom.motivation":"Bir ekipte oyun tasarlamayı öğrenmek istiyorum." };
  for (const [key, value] of Object.entries(values)) await main.locator('[name="' + key + '"]').fill(value);
  for (const field of ["departmentId", "categoryId"]) await main.locator('[name="' + field + '"]').selectOption({ index: 1 });
  await main.getByRole("button", { name: "Başvuruyu gönder" }).click();
  await expect(main.locator(".action-feedback")).toContainText("kaydedildi");
  await page.goto("/giris");
  await page.getByRole("link", { name: /Hoca girişi/ }).click();
  await page.getByRole("button", { name: /Değerlendirme demosunu aç/ }).click();
  await page.locator("section.card").filter({hasText:"Başvurusu Açık"}).getByRole("link",{name:/Başvuruları incele/}).click();
  const article = page.locator("article").filter({hasText:name});
  await expect(article.locator(".review-hints")).toContainText("Godot ve Blender");
  await page.getByRole("link", { name: "Asil ve yedek listesini önizle" }).click();
  await expect(page.locator("#liste")).toContainText(name);
});
